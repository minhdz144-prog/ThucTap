import {
  BUSINESS_TIME,
  HASH_ALGORITHM,
  HASH_ENCODING,
  LOCATION_PURPOSE,
  LOCATION_TYPE,
  MOVEMENT_DIRECTION,
  MOVEMENT_TYPE,
  PAGINATION,
  PRISMA_ERROR,
  REFERENCE_TYPE,
  SORT_ORDER,
  STATUS,
} from '../../../common/constant';
import { assertAssignment } from '../operations/operation-assignment.service';
import { assertExistingLotMetadata } from './lot-metadata';
import {
  OpeningBalanceIdentity,
  openingStockFingerprint,
} from './opening-stock-identity';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';
import { InventoryLedgerService } from '../inventory/inventory-ledger.service';
import {
  toLegacyId,
  toLegacyQuantity,
  toPrismaQuantity,
} from '../inventory/mappers/inventory-ledger.mapper';
import { UomConversionService } from '../master-data/services/uom-conversion.service';
import {
  OperationQueryDto,
  dateFilter,
} from '../operations/dto/operation-query.dto';
import { listWarehouseFilter } from '../operations/warehouse-scope';
import { CancelReceiptDto } from './dto/cancel-receipt.dto';
import { ConfirmReceiptDto } from './dto/confirm-receipt.dto';
import { CreateReceiptDto } from './dto/create-receipt.dto';
import { ImportOpeningStockDto } from './dto/opening-stock.dto';
import { ValidateLotDto } from './dto/validate-lot.dto';

const createMovementEntryKey = (
  referenceType: string,
  referenceId: string,
  referenceLineId: string,
  leg: typeof MOVEMENT_DIRECTION.IN | typeof MOVEMENT_DIRECTION.OUT,
): string =>
  `${referenceType.toLowerCase()}:${createHash(HASH_ALGORITHM)
    .update(`${referenceType}\0${referenceId}\0${referenceLineId}\0${leg}`)
    .digest(HASH_ENCODING)}`;

@Injectable()
export class InboundService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uomConversionService: UomConversionService,
    private readonly inventoryLedgerService: InventoryLedgerService,
  ) {}

  async accessibleWarehouses(
    assignments: Array<{
      warehouse_id: bigint | null;
      role: { role_permissions: Array<{ permission: { code: string } }> };
    }>,
    permissionCode: string,
  ) {
    const permitted = assignments.filter((assignment) =>
      assignment.role.role_permissions.some(
        (entry) => entry.permission.code === permissionCode,
      ),
    );
    const global = permitted.some(
      (assignment) => assignment.warehouse_id === null,
    );
    const ids = permitted.flatMap((assignment) =>
      assignment.warehouse_id === null ? [] : [assignment.warehouse_id],
    );
    const rows = await this.prisma.warehouses.findMany({
      where: { status: STATUS.ACTIVE, ...(global ? {} : { id: { in: ids } }) },
      select: { id: true, code: true, name: true },
      orderBy: { code: SORT_ORDER.ASC },
    });
    return rows.map((warehouse) => ({
      id: Number(warehouse.id),
      code: warehouse.code,
      name: warehouse.name,
    }));
  }

  async supplierOptions() {
    const rows = await this.prisma.suppliers.findMany({
      where: { status: STATUS.ACTIVE },
      select: { id: true, code: true, name: true },
      orderBy: { code: SORT_ORDER.ASC },
    });
    return rows.map((supplier) => ({
      id: Number(supplier.id),
      code: supplier.code,
      name: supplier.name,
    }));
  }

  /**
   * BE-13: Import Opening Stock chống chạy trùng (Idempotent) - Nguyên tắc 7
   */
  async importOpeningStock(dto: ImportOpeningStockDto, actorId: bigint) {
    try {
      const result = await this.prisma.withActor(actorId, async (tx) => {
        const identities: OpeningBalanceIdentity[] = [];
        const existingLedger = await tx.stock_ledger.findFirst({
          where: {
            reference_id: dto.batchCode,
            reference_type: { code: REFERENCE_TYPE.OPENING_STOCK },
          },
        });
        if (existingLedger) {
          throw new ConflictException(
            `Mã đợt import '${dto.batchCode}' đã được thực thi trước đó. Không thể import trùng lặp! (Idempotent Rule)`,
          );
        }

        const warehouse = await tx.warehouses.findUnique({
          where: { id: BigInt(dto.warehouseId) },
        });
        if (!warehouse || warehouse.status !== STATUS.ACTIVE) {
          throw new NotFoundException(
            `Nhà kho #${dto.warehouseId} không tồn tại`,
          );
        }

        // Đảm bảo reference_types OPENING_STOCK tồn tại
        const refType = await tx.reference_types.upsert({
          where: { code: REFERENCE_TYPE.OPENING_STOCK },
          update: {},
          create: {
            code: REFERENCE_TYPE.OPENING_STOCK,
            name: 'Opening Stock',
            description: 'Khởi tạo tồn đầu kỳ',
            created_by: actorId,
            updated_by: actorId,
          },
        });

        // Đảm bảo movement_types INIT tồn tại
        const moveType = await tx.movement_types.upsert({
          where: { code: MOVEMENT_TYPE.INIT },
          update: {},
          create: {
            code: MOVEMENT_TYPE.INIT,
            name: 'Khởi tạo tồn đầu kỳ',
            direction: MOVEMENT_DIRECTION.IN,
            description: 'Nhập số tồn ban đầu',
            created_by: actorId,
            updated_by: actorId,
          },
        });

        const processedItems = [];

        for (const [index, item] of dto.items.entries()) {
          // a. Kiểm tra SKU
          const sku = await tx.skus.findUnique({
            where: { id: BigInt(item.skuId) },
          });
          if (!sku || sku.status !== STATUS.ACTIVE) {
            throw new NotFoundException(`SKU #${item.skuId} không tồn tại`);
          }

          // b. Xử lý Ô kệ vị trí (Bắt buộc location_type = BIN theo Postgres Trigger)
          let locationId = item.locationId ? BigInt(item.locationId) : null;
          let targetLocation: Prisma.locationsGetPayload<
            Record<string, never>
          > | null = null;
          if (locationId) {
            targetLocation = await tx.locations.findUnique({
              where: { id: locationId },
            });
          }
          if (
            locationId &&
            (!targetLocation ||
              targetLocation.location_type !== LOCATION_TYPE.BIN ||
              !targetLocation.is_active ||
              targetLocation.warehouse_id !== BigInt(dto.warehouseId))
          ) {
            throw new BadRequestException(
              `Vị trí #${item.locationId} không hợp lệ trong kho đã chọn`,
            );
          }
          if (!locationId) {
            targetLocation = await tx.locations.findFirst({
              where: {
                warehouse_id: BigInt(dto.warehouseId),
                location_type: LOCATION_TYPE.BIN,
                is_active: true,
              },
            });
            if (!targetLocation) {
              throw new BadRequestException(
                `Kho #${dto.warehouseId} chưa có bất kỳ vị trí dạng BIN nào. Vui lòng tạo ô kệ vị trí BIN trước.`,
              );
            }
            locationId = targetLocation.id;
          }

          await lockAndAssertLocationsAvailable(tx, [locationId!]);

          // c. Xử lý Lô nông sản (Lots) khớp với chính sách is_lot_tracked
          let lotId: bigint | null = null;
          if (sku.is_lot_tracked && !item.lotNo?.trim())
            throw new BadRequestException(`SKU ${sku.sku_code} yêu cầu mã lô`);
          if (sku.is_expiry_tracked && !item.expiryDate)
            throw new BadRequestException(
              `SKU ${sku.sku_code} yêu cầu hạn sử dụng`,
            );
          if (
            item.manufacturedAt &&
            item.expiryDate &&
            new Date(item.expiryDate) < new Date(item.manufacturedAt)
          )
            throw new BadRequestException(
              `Hạn sử dụng trước ngày sản xuất ở dòng ${index + 1}`,
            );
          if (sku.is_lot_tracked) {
            let lot = await tx.lots.findFirst({
              where: { sku_id: BigInt(item.skuId), lot_no: item.lotNo!.trim() },
            });

            if (!lot) {
              lot = await tx.lots.create({
                data: {
                  sku_id: BigInt(item.skuId),
                  lot_no: item.lotNo!.trim(),
                  manufactured_at: item.manufacturedAt
                    ? new Date(item.manufacturedAt)
                    : null,
                  expiry_date: item.expiryDate
                    ? new Date(item.expiryDate)
                    : null,
                  first_received_at: new Date(),
                  status: STATUS.ACTIVE,
                  created_by: actorId,
                  updated_by: actorId,
                },
              });
            }
            assertExistingLotMetadata(lot, item);
            lotId = lot.id;
          }

          identities.push({
            locationId: targetLocation.id,
            skuId: BigInt(item.skuId),
            lotId,
            quantity: item.quantity,
          });
          // Ghi tồn và ledger cùng transaction qua core service.
          const referenceLineId = String(index + 1);
          const movement =
            await this.inventoryLedgerService.recordMovementInTransaction(
              tx,
              {
                entryKey: createMovementEntryKey(
                  REFERENCE_TYPE.OPENING_STOCK,
                  dto.batchCode,
                  referenceLineId,
                  MOVEMENT_DIRECTION.IN,
                ),
                warehouseId: BigInt(dto.warehouseId),
                locationId: targetLocation.id,
                skuId: BigInt(item.skuId),
                lotId,
                movementTypeId: moveType.id,
                referenceTypeId: refType.id,
                referenceId: dto.batchCode,
                referenceLineId,
                qtyChange: toPrismaQuantity(item.quantity).toString(),
                note: `Import tồn đầu kỳ đợt ${dto.batchCode}`,
              },
              { actorId },
            );

          processedItems.push({
            skuId: item.skuId,
            skuCode: sku.sku_code,
            locationId: toLegacyId(targetLocation.id),
            lotNo: item.lotNo,
            quantity: item.quantity,
            qtyOnHandAfter: toLegacyQuantity(movement.ledger.qty_after),
          });
        }

        const fingerprint = openingStockFingerprint(identities);
        // Older imports have no fingerprint. Reconstruct their resolved identities from ledger.
        const legacy = await tx.opening_stock_batches.findMany({
          where: {
            warehouse_id: BigInt(dto.warehouseId),
            content_fingerprint: null,
            batch_code: { not: dto.batchCode },
          },
          select: { batch_code: true },
        });
        if (legacy.length) {
          const entries = await tx.stock_ledger.findMany({
            where: {
              warehouse_id: BigInt(dto.warehouseId),
              reference_type: { code: REFERENCE_TYPE.OPENING_STOCK },
              reference_id: { in: legacy.map((b) => b.batch_code) },
            },
          });
          for (const batch of legacy) {
            const prior = entries.filter(
              (e) => e.reference_id === batch.batch_code,
            );
            if (
              prior.length &&
              openingStockFingerprint(
                prior.map((e) => ({
                  locationId: e.location_id,
                  skuId: e.sku_id,
                  lotId: e.lot_id,
                  quantity: e.qty_change,
                })),
              ) === fingerprint
            )
              throw new ConflictException(
                'Dữ liệu tồn đầu kỳ đã được nhập trước đó với mã đợt khác',
              );
          }
        }
        await tx.opening_stock_batches.create({
          data: {
            batch_code: dto.batchCode,
            warehouse_id: BigInt(dto.warehouseId),
            created_by: actorId,
            content_fingerprint: fingerprint,
          },
        });
        return {
          batchCode: dto.batchCode,
          warehouseId: dto.warehouseId,
          totalItemsImported: processedItems.length,
          items: processedItems,
        };
      });

      return result;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === PRISMA_ERROR.UNIQUE_CONSTRAINT
      )
        throw new ConflictException(
          'Mã đợt hoặc dữ liệu tồn đầu kỳ đã được nhập trước đó; không thể nhập trùng',
        );
      throw error;
    }
  }

  /**
   * BE-14: API Nhận hàng: Tạo bản nháp Phiếu tiếp nhận hàng (GRN)
   */
  async createDraftReceipt(dto: CreateReceiptDto, actorId: bigint) {
    const supplier = await this.prisma.suppliers.findUnique({
      where: { id: BigInt(dto.supplierId) },
    });
    if (!supplier || supplier.status !== STATUS.ACTIVE)
      throw new NotFoundException(
        `Nhà cung cấp #${dto.supplierId} không hoạt động`,
      );

    const warehouse = await this.prisma.warehouses.findUnique({
      where: { id: BigInt(dto.warehouseId) },
    });
    if (!warehouse || warehouse.status !== STATUS.ACTIVE)
      throw new NotFoundException(
        `Nhà kho #${dto.warehouseId} không hoạt động`,
      );

    const receiptNo =
      dto.receiptNo?.trim() ||
      `GRN-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;

    for (const item of dto.items) {
      const [skuUom, mapping] = await Promise.all([
        this.prisma.sku_uoms.findFirst({
          where: {
            sku_id: BigInt(item.skuId),
            uom_id: BigInt(item.uomId),
            is_active: true,
            sku: { status: STATUS.ACTIVE },
            uom: { is_active: true },
          },
          select: {
            id: true,
            sku: { select: { is_lot_tracked: true, is_expiry_tracked: true } },
          },
        }),
        this.prisma.sku_suppliers.findFirst({
          where: {
            sku_id: BigInt(item.skuId),
            supplier_id: BigInt(dto.supplierId),
            status: STATUS.ACTIVE,
          },
          select: { id: true },
        }),
      ]);
      if (!skuUom || !mapping)
        throw new BadRequestException(
          `SKU #${item.skuId} chưa liên kết NCC hoặc UoM #${item.uomId} không hợp lệ`,
        );
      if (skuUom.sku.is_lot_tracked && !item.lotNo?.trim())
        throw new BadRequestException(`SKU #${item.skuId} yêu cầu mã lô`);
      if (skuUom.sku.is_expiry_tracked && !item.expiryDate)
        throw new BadRequestException(`SKU #${item.skuId} yêu cầu hạn sử dụng`);
      if (
        item.manufacturedAt &&
        item.expiryDate &&
        item.expiryDate < item.manufacturedAt
      )
        throw new BadRequestException(
          `SKU #${item.skuId} có hạn sử dụng trước ngày sản xuất`,
        );
    }
    try {
      const receipt = await this.prisma.withActor(actorId, (tx) =>
        tx.receipts.create({
          data: {
            receipt_no: receiptNo,
            supplier_id: BigInt(dto.supplierId),
            warehouse_id: BigInt(dto.warehouseId),
            note: dto.note,
            created_by: actorId,
            updated_by: actorId,
            items: {
              create: dto.items.map((item) => ({
                sku_id: BigInt(item.skuId),
                uom_id: BigInt(item.uomId),
                expected_quantity: item.expectedQuantity,
                lot_no: item.lotNo?.trim() || null,
                manufactured_at: item.manufacturedAt
                  ? new Date(item.manufacturedAt)
                  : null,
                expiry_date: item.expiryDate ? new Date(item.expiryDate) : null,
                note: item.note,
                created_by: actorId,
                updated_by: actorId,
              })),
            },
          },
          include: {
            supplier: true,
            warehouse: true,
            items: { include: { sku: true, uom: true } },
          },
        }),
      );
      return this.mapReceipt(receipt);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === PRISMA_ERROR.UNIQUE_CONSTRAINT
      )
        throw new ConflictException('Mã phiếu nhận hàng đã tồn tại');
      throw error;
    }
  }

  async listReceipts(warehouseId: bigint) {
    const rows = await this.prisma.receipts.findMany({
      where: { warehouse_id: warehouseId },
      include: {
        supplier: true,
        warehouse: true,
        items: { include: { sku: true, uom: true } },
      },
      orderBy: { created_at: SORT_ORDER.DESC },
      take: PAGINATION.MAX_PAGE_SIZE,
    });
    return rows.map((row) => this.mapReceipt(row));
  }

  async listReceiptPage(query: OperationQueryDto) {
    const where: Prisma.receiptsWhereInput = {
      ...listWarehouseFilter(this.prisma, query.warehouseId),
      created_at: dateFilter(query),
      ...(query.search
        ? {
            OR: [
              { receipt_no: { contains: query.search, mode: 'insensitive' } },
              {
                supplier: {
                  name: { contains: query.search, mode: 'insensitive' },
                },
              },
              {
                items: {
                  some: {
                    sku: {
                      OR: [
                        {
                          sku_code: {
                            contains: query.search,
                            mode: 'insensitive',
                          },
                        },
                        {
                          name: { contains: query.search, mode: 'insensitive' },
                        },
                      ],
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };
    const filtered = {
      ...where,
      ...(query.status ? { status: query.status } : {}),
    };
    const [rows, total, stats] = await Promise.all([
      this.prisma.receipts.findMany({
        where: filtered,
        include: {
          supplier: true,
          warehouse: true,
          items: { include: { sku: true, uom: true } },
        },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.receipts.count({ where: filtered }),
      this.prisma.receipts.groupBy({ by: ['status'], where, _count: true }),
    ]);
    return {
      items: rows.map((row) => this.mapReceipt(row)),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
      stats: Object.fromEntries(stats.map((row) => [row.status, row._count])),
    };
  }

  async receiptOptions(supplierId: bigint) {
    const supplier = await this.prisma.suppliers.findUnique({
      where: { id: supplierId },
      select: { status: true },
    });
    if (supplier?.status !== STATUS.ACTIVE)
      throw new NotFoundException('Nhà cung cấp không hoạt động');
    const links = await this.prisma.sku_suppliers.findMany({
      where: {
        supplier_id: supplierId,
        status: STATUS.ACTIVE,
        sku: { status: STATUS.ACTIVE },
      },
      include: {
        sku: {
          include: {
            sku_uoms: {
              where: {
                is_active: true,
                conversion_type: 'FIXED',
                factor_to_base: { gt: 0 },
                uom: { is_active: true },
              },
              include: { uom: true },
            },
          },
        },
      },
      orderBy: { sku: { sku_code: SORT_ORDER.ASC } },
    });
    return links.map((link) => ({
      skuId: Number(link.sku_id),
      skuCode: link.sku.sku_code,
      skuName: link.sku.name,
      isLotTracked: link.sku.is_lot_tracked,
      isExpiryTracked: link.sku.is_expiry_tracked,
      uoms: link.sku.sku_uoms.map((item) => ({
        id: Number(item.uom_id),
        code: item.uom.code,
        name: item.uom.name,
        isBase: item.is_base,
        factorToBase: Number(item.factor_to_base),
      })),
    }));
  }

  async getReceipt(id: bigint, warehouseId: bigint) {
    const row = await this.prisma.receipts.findFirst({
      where: { id, warehouse_id: warehouseId },
      include: {
        supplier: true,
        warehouse: true,
        items: { include: { sku: true, uom: true } },
      },
    });
    if (!row)
      throw new NotFoundException('Phiếu nhận hàng không tồn tại trong kho');
    return this.mapReceipt(row);
  }

  private mapReceipt(
    row: Prisma.receiptsGetPayload<{
      include: {
        supplier: true;
        warehouse: true;
        items: { include: { sku: true; uom: true } };
      };
    }>,
  ) {
    return {
      id: Number(row.id),
      receiptNo: row.receipt_no,
      status: row.status,
      supplier: {
        id: Number(row.supplier.id),
        code: row.supplier.code,
        name: row.supplier.name,
      },
      warehouse: {
        id: Number(row.warehouse.id),
        code: row.warehouse.code,
        name: row.warehouse.name,
      },
      note: row.note,
      createdAt: row.created_at,
      confirmedAt: row.confirmed_at,
      items: row.items.map((item) => ({
        id: Number(item.id),
        skuId: Number(item.sku_id),
        skuCode: item.sku.sku_code,
        skuName: item.sku.name,
        uomId: Number(item.uom_id),
        uomCode: item.uom.code,
        expectedQuantity: Number(item.expected_quantity),
        receivedQuantity:
          item.received_quantity == null
            ? null
            : Number(item.received_quantity),
        lotNo: item.lot_no,
        manufacturedAt: item.manufactured_at,
        expiryDate: item.expiry_date,
        note: item.note,
      })),
    };
  }

  /**
   * BE-15: API Nhận hàng: Kiểm tra & Xác thực mã Lô và Hạn sử dụng (BR-D-04, BR-D-05)
   */
  async validateLot(dto: ValidateLotDto) {
    const sku = await this.prisma.skus.findUnique({
      where: { id: BigInt(dto.skuId) },
    });
    if (!sku) throw new NotFoundException(`SKU #${dto.skuId} không tồn tại`);

    this.assertLotDetails(sku, dto);

    let remainingShelfLifeDays: number | null = null;

    if (dto.manufacturedAt && dto.expiryDate) {
      const exp = new Date(dto.expiryDate);
      const diffTime = exp.getTime() - new Date().getTime();
      remainingShelfLifeDays = Math.ceil(diffTime / BUSINESS_TIME.DAY_MS);
    }

    return {
      isValid: true,
      skuId: dto.skuId,
      skuCode: sku.sku_code,
      skuName: sku.name,
      lotNo: dto.lotNo,
      manufacturedAt: dto.manufacturedAt || null,
      expiryDate: dto.expiryDate || null,
      remainingShelfLifeDays,
    };
  }

  private assertLotDetails(
    sku: Prisma.skusGetPayload<Record<string, never>>,
    dto: ValidateLotDto,
  ): void {
    // BR-D-04: Nông sản bắt buộc phải có mã Lô nếu is_lot_tracked = true
    if (sku.is_lot_tracked && (!dto.lotNo || !dto.lotNo.trim())) {
      throw new BadRequestException(
        `Nông sản '${sku.name}' (${sku.sku_code}) được cấu hình quản lý theo Lô, bắt buộc phải nhập mã Lô (BR-D-04)`,
      );
    }

    // BR-D-05: Nông sản bắt buộc phải có Hạn sử dụng nếu is_expiry_tracked = true
    if (sku.is_expiry_tracked && !dto.expiryDate) {
      throw new BadRequestException(
        `Nông sản '${sku.name}' (${sku.sku_code}) được cấu hình quản lý Hạn sử dụng, bắt buộc phải nhập ngày hết hạn (BR-D-05)`,
      );
    }

    if (dto.manufacturedAt && dto.expiryDate) {
      const mfg = new Date(dto.manufacturedAt);
      const exp = new Date(dto.expiryDate);

      if (exp < mfg) {
        throw new BadRequestException(
          `Hạn sử dụng (${dto.expiryDate}) phải lớn hơn hoặc bằng ngày sản xuất (${dto.manufacturedAt})`,
        );
      }
    }
  }

  /**
   * BE-16: API Nhận hàng: Xác nhận nhập kho & Ghi thẻ kho nguyên tử (RECEIPT -> RECV Location)
   */
  async confirmReceipt(dto: ConfirmReceiptDto, actorId: bigint) {
    const confirmedResult = await this.prisma.withActor(actorId, async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`wms-operations:${dto.warehouseId}`}, 0))::text`;
      await tx.$queryRaw`SELECT id FROM public.receipts WHERE id = ${BigInt(dto.receiptId)} FOR UPDATE`;
      const receipt = await tx.receipts.findUnique({
        where: { id: BigInt(dto.receiptId) },
        include: { items: true },
      });
      if (!receipt || receipt.warehouse_id !== BigInt(dto.warehouseId))
        throw new NotFoundException(
          'Phiếu nhận hàng không tồn tại trong kho đã chọn',
        );
      if (receipt.status !== STATUS.DRAFT)
        throw new ConflictException(
          'Phiếu nhận hàng không còn ở trạng thái bản nháp',
        );
      await assertAssignment(tx, 'INBOUND', receipt.id, actorId);
      const submittedLineIds = dto.receivedItems.map((item) => item.lineId);
      if (
        new Set(submittedLineIds).size !== receipt.items.length ||
        dto.receivedItems.length !== receipt.items.length ||
        receipt.items.some(
          (line) => !submittedLineIds.includes(Number(line.id)),
        )
      )
        throw new BadRequestException(
          'Danh sách dòng nhận hàng không khớp với phiếu',
        );

      // Đảm bảo reference_types RECEIPT tồn tại
      const refType = await tx.reference_types.upsert({
        where: { code: REFERENCE_TYPE.RECEIPT },
        update: {},
        create: {
          code: REFERENCE_TYPE.RECEIPT,
          name: 'Goods Receipt',
          description: 'Phiếu tiếp nhận hàng',
          created_by: actorId,
          updated_by: actorId,
        },
      });

      // Đảm bảo movement_types RECEIPT tồn tại
      const moveType = await tx.movement_types.upsert({
        where: { code: MOVEMENT_TYPE.RECEIPT },
        update: {},
        create: {
          code: MOVEMENT_TYPE.RECEIPT,
          name: 'Nhập hàng từ NCC',
          direction: MOVEMENT_DIRECTION.IN,
          description: 'Bút toán nhập kho từ nhà cung cấp',
          created_by: actorId,
          updated_by: actorId,
        },
      });

      const confirmedItems = [];

      for (const item of dto.receivedItems) {
        const receiptLine = receipt.items.find(
          (line) => line.id === BigInt(item.lineId),
        );
        if (
          !receiptLine ||
          receiptLine.sku_id !== BigInt(item.skuId) ||
          receiptLine.uom_id !== BigInt(item.uomId)
        )
          throw new BadRequestException(
            `Dòng #${item.lineId} không khớp SKU hoặc UoM của phiếu`,
          );
        // 1. Validate SKU & Lot
        const sku = await tx.skus.findUnique({
          where: { id: BigInt(item.skuId) },
        });
        if (!sku)
          throw new NotFoundException(`SKU #${item.skuId} không tồn tại`);
        this.assertLotDetails(sku, {
          skuId: item.skuId,
          lotNo: item.lotNo,
          manufacturedAt: item.manufacturedAt,
          expiryDate: item.expiryDate,
        });

        // 2. Quy đổi số lượng về Base UoM
        const conversion =
          await this.uomConversionService.convertToBaseQuantity(
            item.skuId,
            item.uomId,
            item.receivedQuantity,
            tx,
          );

        // 3. Tìm hoặc tạo Lô nông sản (nếu sku.is_lot_tracked = true)
        let lotId: bigint | null = null;
        if (sku.is_lot_tracked) {
          let lot = await tx.lots.findFirst({
            where: { sku_id: BigInt(item.skuId), lot_no: item.lotNo!.trim() },
          });
          if (!lot) {
            lot = await tx.lots.create({
              data: {
                sku_id: BigInt(item.skuId),
                lot_no: item.lotNo!.trim(),
                manufactured_at: item.manufacturedAt
                  ? new Date(item.manufacturedAt)
                  : null,
                expiry_date: item.expiryDate ? new Date(item.expiryDate) : null,
                first_received_at: new Date(),
                status: STATUS.ACTIVE,
                created_by: actorId,
                updated_by: actorId,
              },
            });
          }
          assertExistingLotMetadata(lot, item);
          lotId = lot.id;
        }

        // 4. Tìm ô kệ Cửa nhận RECV (Bắt buộc location_type = BIN theo Postgres Trigger)
        let locationId = item.locationId ? BigInt(item.locationId) : null;
        let targetLocation: Prisma.locationsGetPayload<
          Record<string, never>
        > | null = null;
        if (locationId) {
          targetLocation = await tx.locations.findUnique({
            where: { id: locationId },
          });
        }
        if (
          locationId &&
          (!targetLocation ||
            targetLocation.location_type !== LOCATION_TYPE.BIN ||
            targetLocation.purpose !== LOCATION_PURPOSE.RECV ||
            !targetLocation.is_active ||
            targetLocation.warehouse_id !== receipt.warehouse_id)
        )
          throw new BadRequestException(
            `Vị trí #${item.locationId} không phải BIN nhận hàng trong kho của phiếu`,
          );
        if (!locationId) {
          targetLocation = await tx.locations.findFirst({
            where: {
              warehouse_id: receipt.warehouse_id,
              location_type: LOCATION_TYPE.BIN,
              purpose: LOCATION_PURPOSE.RECV,
              is_active: true,
            },
          });
          if (!targetLocation) {
            throw new BadRequestException(
              'Hệ thống chưa có bất kỳ vị trí dạng BIN nào để nhận hàng',
            );
          }
          locationId = targetLocation.id;
        }

        await lockAndAssertLocationsAvailable(tx, [locationId!]);

        const warehouseId = targetLocation.warehouse_id;

        // Ghi tồn và ledger cùng transaction qua core service.
        const referenceId = `GRN-${dto.receiptId}`;
        const referenceLineId = String(item.lineId);
        const movement =
          await this.inventoryLedgerService.recordMovementInTransaction(
            tx,
            {
              entryKey: createMovementEntryKey(
                REFERENCE_TYPE.RECEIPT,
                referenceId,
                referenceLineId,
                MOVEMENT_DIRECTION.IN,
              ),
              warehouseId,
              locationId: targetLocation.id,
              skuId: BigInt(item.skuId),
              lotId,
              movementTypeId: moveType.id,
              referenceTypeId: refType.id,
              referenceId,
              referenceLineId,
              qtyChange: toPrismaQuantity(conversion.baseQuantity).toString(),
              note: `Nhập kho từ phiếu tiếp nhận GRN #${dto.receiptId}`,
            },
            { actorId },
          );

        await tx.receipt_lines.update({
          where: { id: receiptLine.id },
          data: {
            received_quantity: item.receivedQuantity,
            lot_no: item.lotNo ?? null,
            manufactured_at: item.manufacturedAt
              ? new Date(item.manufacturedAt)
              : null,
            expiry_date: item.expiryDate ? new Date(item.expiryDate) : null,
            location_id: locationId,
          },
        });

        confirmedItems.push({
          skuId: item.skuId,
          lotNo: item.lotNo,
          receivedQuantity: item.receivedQuantity,
          baseQuantity: conversion.baseQuantity,
          locationId: toLegacyId(targetLocation.id),
          qtyOnHandAtRecv: toLegacyQuantity(movement.ledger.qty_after),
        });
      }

      await tx.receipts.update({
        where: { id: receipt.id },
        data: {
          status: STATUS.CONFIRMED,
          confirmed_at: new Date(),
          updated_by: actorId,
        },
      });

      return {
        receiptId: dto.receiptId,
        status: STATUS.CONFIRMED,
        totalItemsConfirmed: confirmedItems.length,
        items: confirmedItems,
      };
    });

    return confirmedResult;
  }

  async cancelReceipt(dto: CancelReceiptDto, actorId: bigint) {
    return this.prisma.withActor(actorId, async (tx) => {
      // Share the same lock as confirmation so only one DRAFT transition can succeed.
      await tx.$queryRaw`SELECT id FROM public.receipts WHERE id = ${BigInt(dto.receiptId)} FOR UPDATE`;
      const receipt = await tx.receipts.findUnique({
        where: { id: BigInt(dto.receiptId) },
      });
      if (!receipt || receipt.warehouse_id !== BigInt(dto.warehouseId)) {
        throw new NotFoundException(
          'Phiếu nhận hàng không tồn tại trong kho đã chọn',
        );
      }
      if (receipt.status !== STATUS.DRAFT) {
        throw new ConflictException(
          'Chỉ được hủy phiếu nhận hàng ở trạng thái bản nháp',
        );
      }
      await tx.receipts.update({
        where: { id: receipt.id },
        data: { status: STATUS.CANCELLED, updated_by: actorId },
      });
      return { receiptId: dto.receiptId, status: STATUS.CANCELLED };
    });
  }
}
