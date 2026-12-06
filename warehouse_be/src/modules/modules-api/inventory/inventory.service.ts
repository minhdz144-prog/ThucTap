import {
  PAGINATION,
  PRISMA_ERROR,
  SORT_ORDER,
  STATUS,
} from '../../../common/constant';
import {
  assertExportSize,
  csvDocument,
} from '../../../common/helpers/csv.helper';
import { InventoryLedgerService } from './inventory-ledger.service';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  LOCATION_PURPOSE,
  LOCATION_TYPE,
  REFERENCE_TYPE,
} from '../../../common/constant';
import { ReadService } from '../../../common/interfaces';
import { validateForPersistence } from '../../../common/validation';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';
import {
  assertOutboundLot,
  lockLot,
  minimumOutboundExpiry,
  minimumShelfLifeDays,
} from '../operations/lot-policy';
import {
  listWarehouseFilter,
  assertWarehouseScope,
} from '../operations/warehouse-scope';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { QueryInventoryDto } from './dto/query-inventory.dto';
import {
  canReadReference,
  inventoryDates,
  InventoryReadAccess,
  inventoryWhere,
} from './inventory-query';
import {
  InventoryDetailResult,
  InventoryListResult,
} from './types/inventory-service.types';
import { ReservationPersistenceDto } from './validation/inventory-persistence.dto';

@Injectable()
export class InventoryService
  implements
    ReadService<
      number | string,
      QueryInventoryDto,
      InventoryListResult,
      InventoryDetailResult
    >
{
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: InventoryLedgerService,
  ) {}

  async findAll(query: QueryInventoryDto, access?: InventoryReadAccess) {
    const {
      page = PAGINATION.FIRST_PAGE,
      pageSize = PAGINATION.LEGACY_PAGE_SIZE,
    } = query;
    const skip = (page - 1) * pageSize;

    const where = inventoryWhere(this.prisma, query, access);
    const references = access
      ? ({
          sku: {
            select: {
              id: true,
              sku_code: true,
              name: true,
              category: { select: { name: true } },
              sku_uoms: {
                where: { is_base: true, is_active: true },
                select: { uom: { select: { code: true, name: true } } },
              },
            },
          },
          location: { select: { id: true, code: true, full_path: true } },
        } as const)
      : {};
    const orderBy: Prisma.inventoryOrderByWithRelationInput[] =
      query.sort === 'expiry'
        ? [
            { lot: { expiry_date: { sort: 'asc', nulls: 'last' } } },
            { id: 'asc' },
          ]
        : query.sort === 'sku'
          ? [{ sku: { sku_code: 'asc' } }, { id: 'asc' }]
          : [{ updated_at: SORT_ORDER.DESC }, { id: SORT_ORDER.DESC }];

    const [items, total] = await Promise.all([
      this.prisma.inventory.findMany({
        where,
        skip,
        take: pageSize,
        include: {
          lot: true,
          ...references,
        },
        orderBy,
      }),
      this.prisma.inventory.count({ where }),
    ]);

    return {
      items: access
        ? items.map((item) => ({
            ...item,
            sku: canReadReference(access.sku, item.warehouse_id)
              ? item.sku
              : undefined,
            location: canReadReference(access.location, item.warehouse_id)
              ? item.location
              : undefined,
          }))
        : items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async exportCsv(query: QueryInventoryDto, access: InventoryReadAccess) {
    const where = inventoryWhere(this.prisma, query, access);
    return this.prisma.$transaction(
      async (tx) => {
        const total = await tx.inventory.count({ where });
        assertExportSize(total);
        const rows: Array<Array<string | number | null>> = [];
        let cursor: bigint | undefined;
        for (;;) {
          const items = await tx.inventory.findMany({
            where,
            orderBy: { id: 'asc' },
            take: 1000,
            ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
            include: {
              warehouse: true,
              location: true,
              lot: true,
              sku: {
                include: {
                  sku_uoms: {
                    where: { is_base: true, is_active: true },
                    include: { uom: true },
                  },
                },
              },
            },
          });
          for (const item of items) {
            const skuVisible = canReadReference(access.sku, item.warehouse_id),
              locationVisible = canReadReference(
                access.location,
                item.warehouse_id,
              );
            rows.push([
              item.id.toString(),
              item.warehouse.code,
              skuVisible ? item.sku.sku_code : null,
              skuVisible ? item.sku.name : null,
              locationVisible
                ? (item.location.full_path ?? item.location.code)
                : null,
              item.lot?.lot_no ?? null,
              item.lot?.expiry_date?.toISOString().slice(0, 10) ?? null,
              skuVisible ? (item.sku.sku_uoms[0]?.uom.code ?? null) : null,
              item.qty_on_hand.toString(),
              item.qty_reserved.toString(),
              item.qty_available.toString(),
              item.is_blocked ? 'Có' : 'Không',
            ]);
          }
          if (items.length < 1000) break;
          cursor = items[items.length - 1].id;
        }
        return {
          fileName: 'ton-kho.csv',
          total,
          content: csvDocument(
            [
              'ID',
              'Kho',
              'SKU',
              'Tên hàng',
              'Vị trí',
              'Lô',
              'HSD',
              'UOM',
              'Tồn',
              'Giữ',
              'Khả dụng',
              'Đang chặn',
            ],
            rows,
            [8, 9, 10],
          ),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: 30000,
      },
    );
  }

  async summary(query: QueryInventoryDto, access?: InventoryReadAccess) {
    const dates = inventoryDates();
    const where = inventoryWhere(this.prisma, query, access, dates);
    const visible = { inventory: { some: where } };
    const [
      totalBalances,
      totalSkus,
      totalLots,
      nearExpiryLots,
      expiredLots,
      validLots,
      categories,
    ] = await Promise.all([
      this.prisma.inventory.count({ where }),
      this.prisma.skus.count({ where: visible }),
      this.prisma.lots.count({ where: visible }),
      this.prisma.lots.count({
        where: {
          ...visible,
          expiry_date: { gte: dates.today, lte: dates.warning },
        },
      }),
      this.prisma.lots.count({
        where: { ...visible, expiry_date: { lt: dates.today } },
      }),
      this.prisma.lots.count({
        where: { ...visible, expiry_date: { gt: dates.warning } },
      }),
      this.prisma.categories.findMany({
        where: {
          skus: {
            some: {
              inventory: {
                some: {
                  AND: [
                    inventoryWhere(this.prisma, {
                      warehouseId: query.warehouseId,
                    }),
                    access?.sku === null
                      ? {}
                      : { warehouse_id: { in: access?.sku ?? [] } },
                  ],
                },
              },
            },
          },
        },
        select: { name: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return {
      totalBalances,
      totalSkus,
      totalLots,
      nearExpiryLots,
      expiredLots,
      validLots,
      untrackedLots: totalLots - nearExpiryLots - expiredLots - validLots,
      asOfDate: dates.today.toISOString().slice(0, 10),
      categories:
        access?.sku === null || access?.sku.length
          ? [...new Set(categories.map((item) => item.name))]
          : [],
    };
  }

  async locationSummary(query: QueryInventoryDto) {
    const scoped = inventoryWhere(this.prisma, {
      warehouseId: query.warehouseId,
    });
    const group = (extra: Prisma.inventoryWhereInput) =>
      this.prisma.inventory.groupBy({
        by: ['location_id'],
        where: { AND: [scoped, extra] },
        _count: { _all: true },
      });
    const [stocked, available, blocked, frozen] = await Promise.all([
      group({ qty_on_hand: { gt: 0 } }),
      group({ qty_available: { gt: 0 }, is_blocked: false }),
      group({ is_blocked: true }),
      this.prisma.cycle_count_location_locks.findMany({
        where: {
          location: listWarehouseFilter(this.prisma, query.warehouseId),
        },
        select: { location_id: true },
      }),
    ]);
    const counts = (rows: typeof stocked) =>
      new Map(rows.map((row) => [row.location_id.toString(), row._count._all]));
    const stockMap = counts(stocked),
      availableMap = counts(available),
      blockedMap = counts(blocked);
    const ids = new Set([
      ...stockMap.keys(),
      ...availableMap.keys(),
      ...blockedMap.keys(),
      ...frozen.map((row) => row.location_id.toString()),
    ]);
    const frozenIds = new Set(frozen.map((row) => row.location_id.toString()));
    return {
      items: [...ids].map((locationId) => ({
        locationId,
        frozen: frozenIds.has(locationId),
        balances: stockMap.get(locationId) ?? 0,
        availableBalances: availableMap.get(locationId) ?? 0,
        blockedBalances: blockedMap.get(locationId) ?? 0,
      })),
    };
  }

  async findOne(id: number | string, access?: InventoryReadAccess) {
    const record = await this.prisma.inventory.findUnique({
      where: { id: BigInt(id) },
      include: {
        sku: {
          include: {
            sku_uoms: {
              where: { is_base: true, is_active: true },
              select: { uom: { select: { code: true, name: true } } },
            },
          },
        },
        location: true,
        lot: true,
        reservations: { orderBy: { reserved_at: SORT_ORDER.DESC } },
      },
    });
    if (!record) {
      throw new NotFoundException(`Inventory record #${id} not found`);
    }
    assertWarehouseScope(this.prisma, record.warehouse_id);
    if (access)
      return {
        ...record,
        sku: canReadReference(access.sku, record.warehouse_id)
          ? record.sku
          : undefined,
        location: canReadReference(access.location, record.warehouse_id)
          ? record.location
          : undefined,
      };
    return record;
  }

  async createReservation(dto: CreateReservationDto) {
    const actorId = this.prisma.currentActorId();
    try {
      return await this.prisma.withActor(actorId, async (tx) => {
        let inv = await tx.inventory.findUnique({
          where: { id: BigInt(dto.inventoryId) },
          include: { sku: true, lot: true, location: true },
        });

        if (!inv) {
          throw new NotFoundException(
            `Inventory record #${dto.inventoryId} not found`,
          );
        }
        assertWarehouseScope(this.prisma, inv.warehouse_id);
        await lockAndAssertLocationsAvailable(tx, [inv.location_id]);
        await tx.$queryRaw`SELECT id FROM inventory WHERE id = ${inv.id} FOR UPDATE`;
        await lockLot(tx, inv.lot_id);
        inv = await tx.inventory.findUnique({
          where: { id: inv.id },
          include: { sku: true, lot: true, location: true },
        });
        if (!inv) throw new NotFoundException('Tồn kho không tồn tại');
        if (
          inv.is_blocked ||
          !inv.location.is_active ||
          !inv.location.is_pickable ||
          inv.location.location_type !== LOCATION_TYPE.BIN ||
          ![LOCATION_PURPOSE.STORAGE, LOCATION_PURPOSE.NEAR_EXPIRY].some(
            (purpose) => purpose === inv.location.purpose,
          )
        )
          throw new BadRequestException(
            'Chỉ giữ hàng tại ô lưu trữ đang hoạt động và cho phép lấy hàng',
          );
        const reference = await tx.reference_types.findUnique({
          where: { id: BigInt(dto.referenceTypeId) },
        });
        if (!reference?.is_active)
          throw new BadRequestException('Loại chứng từ giữ hàng không hợp lệ');
        let shelfLifeDays = minimumShelfLifeDays();
        let deliveryDate = dto.deliveryDate ? new Date(dto.deliveryDate) : null;
        if (
          (
            [
              REFERENCE_TYPE.OUTBOUND,
              REFERENCE_TYPE.OUTBOUND_STAGED,
              REFERENCE_TYPE.SO,
            ] as readonly string[]
          ).includes(reference.code)
        ) {
          const order = await tx.outbound_orders.findFirst({
            where: {
              order_no: dto.referenceId,
              warehouse_id: inv.warehouse_id,
            },
          });
          if (!order)
            throw new BadRequestException(
              'Đơn xuất giữ hàng không tồn tại trong kho',
            );
          deliveryDate = order.delivery_date;
          shelfLifeDays = order.minimum_shelf_life_days;
        }
        assertOutboundLot(
          inv,
          minimumOutboundExpiry(deliveryDate, new Date(), shelfLifeDays),
        );

        await this.ledger.changeReservedInTransaction(
          tx,
          BigInt(dto.inventoryId),
          new Prisma.Decimal(dto.quantity),
        );

        const reservationData = validateForPersistence(
          ReservationPersistenceDto,
          {
            inventoryId: BigInt(dto.inventoryId),
            referenceTypeId: BigInt(dto.referenceTypeId),
            referenceId: dto.referenceId,
            quantity: String(dto.quantity),
            status: STATUS.ACTIVE,
            actorId,
          },
        );
        const reservation = await tx.inventory_reservations.create({
          data: {
            inventory_id: reservationData.inventoryId,
            reference_type_id: reservationData.referenceTypeId,
            reference_id: reservationData.referenceId,
            quantity: reservationData.quantity,
            status: reservationData.status,
            created_by: reservationData.actorId,
            updated_by: reservationData.actorId,
          },
        });

        return reservation;
      });
    } catch (error) {
      if (
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === PRISMA_ERROR.RECORD_NOT_FOUND) ||
        (error as any)?.code === PRISMA_ERROR.RECORD_NOT_FOUND
      ) {
        throw new ConflictException(
          'Inventory record was modified concurrently. Please retry.',
        );
      }
      throw error;
    }
  }
}
