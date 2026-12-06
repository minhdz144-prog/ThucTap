import {
  assertExportSize,
  csvDocument,
} from '../../../common/helpers/csv.helper';
import {
  EXPIRY_WARNING_DAYS,
  ExpiryRiskFilter,
  LEDGER_TRANSACTION_TYPE,
  MOVEMENT_TYPE,
  PAGINATION,
  QUERY_MODE,
  REFERENCE_TYPE,
  SORT_ORDER,
} from '../../../common/constant';

import {
  dateFilter,
  OperationQueryDto,
} from '../operations/dto/operation-query.dto';
import { OutboundReturnsService } from '../outbound/outbound-returns.service';
import {
  listWarehouseFilter,
  listWarehouseSql,
} from '../operations/warehouse-scope';
import {
  businessToday,
  addCalendarDays,
  expiryDays,
  expiryRisk,
} from '../operations/expiry-date';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { InventoryVisualQueryDto } from './dto/inventory-visual-query.dto';
import { StockLedgerHistoryQueryDto } from './dto/stock-ledger-history-query.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly returns: OutboundReturnsService,
  ) {}

  async getStockLedger(query: StockLedgerHistoryQueryDto) {
    this.validateDates(query);
    if (query.transactionType === LEDGER_TRANSACTION_TYPE.RETURN) {
      if (
        (query.movementTypeCode &&
          query.movementTypeCode !== MOVEMENT_TYPE.RETURN_IN) ||
        (query.referenceTypeCode &&
          query.referenceTypeCode !== REFERENCE_TYPE.CUSTOMER_RETURN)
      )
        throw new BadRequestException(
          'Bộ lọc không phù hợp transactionType=RETURN',
        );
      return this.returns.list(query);
    }
    return this.getStockLedgerHistory(query);
  }

  private validateDates(query: StockLedgerHistoryQueryDto) {
    dateFilter(query as OperationQueryDto);
  }

  /**
   * BE-33: API Báo cáo Tồn kho trực quan theo Kệ/Lô & Cảnh báo hạn dùng
   */
  async getInventoryVisual(query: InventoryVisualQueryDto) {
    const warehouseFilter = listWarehouseFilter(this.prisma, query.warehouseId);
    const warehouse =
      query.warehouseId === undefined
        ? null
        : await this.prisma.warehouses.findUnique({
            where: { id: BigInt(query.warehouseId) },
          });
    if (query.warehouseId !== undefined && !warehouse) {
      throw new NotFoundException(
        `Nhà kho #${query.warehouseId} không tồn tại`,
      );
    }

    const where: Prisma.inventoryWhereInput = {
      ...warehouseFilter,
    };

    if (query.locationId) {
      where.location_id = BigInt(query.locationId);
    }
    if (query.skuId) {
      where.sku_id = BigInt(query.skuId);
    }
    if (query.search) {
      const searchTerm = query.search.trim();
      where.OR = [
        {
          sku: {
            sku_code: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE },
          },
        },
        {
          sku: { name: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE } },
        },
        {
          location: {
            code: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE },
          },
        },
        {
          location: {
            full_path: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE },
          },
        },
        {
          lot: {
            lot_no: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE },
          },
        },
      ];
    }

    const now = new Date();
    const today = businessToday(now),
      day3 = addCalendarDays(today, EXPIRY_WARNING_DAYS.URGENT),
      day7 = addCalendarDays(today, EXPIRY_WARNING_DAYS.SOON);
    const riskWhere: Prisma.inventoryWhereInput =
      query.expiryRisk === ExpiryRiskFilter.EXPIRED
        ? { lot: { expiry_date: { lt: today } } }
        : query.expiryRisk === ExpiryRiskFilter.EXPIRING_3_DAYS
          ? { lot: { expiry_date: { gte: today, lte: day3 } } }
          : query.expiryRisk === ExpiryRiskFilter.EXPIRING_7_DAYS
            ? { lot: { expiry_date: { gt: day3, lte: day7 } } }
            : query.expiryRisk === ExpiryRiskFilter.SAFE
              ? {
                  OR: [
                    { lot_id: null },
                    { lot: { expiry_date: null } },
                    { lot: { expiry_date: { gt: day7 } } },
                  ],
                }
              : {};
    const filteredWhere = { AND: [where, riskWhere] };
    const page = query.page || PAGINATION.FIRST_PAGE,
      limit = query.limit || PAGINATION.DEFAULT_PAGE_SIZE;
    const [total, rawItems, summaries] = await Promise.all([
      this.prisma.inventory.count({ where: filteredWhere }),
      this.prisma.inventory.findMany({
        where: filteredWhere,
        include: {
          location: true,
          warehouse: true,
          sku: { include: { category: true } },
          lot: true,
        },
        orderBy: [
          { location: { code: SORT_ORDER.ASC } },
          { sku: { sku_code: SORT_ORDER.ASC } },
          { id: SORT_ORDER.ASC },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.$queryRaw<
        {
          stock: Prisma.Decimal;
          reserved: Prisma.Decimal;
          available: Prisma.Decimal;
          skus: bigint;
          lots: bigint;
          exp3: bigint;
          exp7: bigint;
          expired: bigint;
        }[]
      >`
        SELECT COALESCE(SUM(i.qty_on_hand),0) stock, COALESCE(SUM(i.qty_reserved),0) reserved,
          COALESCE(SUM(i.qty_available),0) available,
          COUNT(DISTINCT i.sku_id) FILTER (WHERE i.qty_on_hand>0) skus,
          COUNT(DISTINCT i.lot_id) FILTER (WHERE i.qty_on_hand>0) lots,
          COUNT(DISTINCT i.lot_id) FILTER (WHERE i.qty_on_hand>0 AND l.expiry_date >= ${today.toISOString().slice(0, 10)}::date AND l.expiry_date <= ${day3.toISOString().slice(0, 10)}::date) exp3,
          COUNT(DISTINCT i.lot_id) FILTER (WHERE i.qty_on_hand>0 AND l.expiry_date > ${day3.toISOString().slice(0, 10)}::date AND l.expiry_date <= ${day7.toISOString().slice(0, 10)}::date) exp7,
          COUNT(DISTINCT i.lot_id) FILTER (WHERE i.qty_on_hand>0 AND l.expiry_date < ${today.toISOString().slice(0, 10)}::date) expired
        FROM inventory i JOIN skus s ON s.id=i.sku_id JOIN locations p ON p.id=i.location_id LEFT JOIN lots l ON l.id=i.lot_id
        WHERE ${this.inventorySqlWhere(query)}`,
    ]);
    const processedItems = rawItems.map((item) => {
      const daysUntilExpiry = expiryDays(item.lot?.expiry_date ?? null, now);
      const expiryStatus = expiryRisk(item.lot?.expiry_date ?? null, now);

      return {
        inventoryId: Number(item.id),
        warehouseId: Number(item.warehouse_id),
        warehouseName: item.warehouse.name,
        location: {
          id: Number(item.location.id),
          code: item.location.code,
          fullPath: item.location.full_path,
          locationType: item.location.location_type,
          purpose: item.location.purpose,
        },
        sku: {
          id: Number(item.sku.id),
          skuCode: item.sku.sku_code,
          name: item.sku.name,
          categoryName: item.sku.category?.name || null,
        },
        lot: item.lot
          ? {
              id: Number(item.lot.id),
              lotNo: item.lot.lot_no,
              manufacturedAt: item.lot.manufactured_at
                ? item.lot.manufactured_at.toISOString()
                : null,
              expiryDate: item.lot.expiry_date
                ? item.lot.expiry_date.toISOString()
                : null,
              daysUntilExpiry,
              expiryStatus,
            }
          : null,
        qtyOnHand: Number(item.qty_on_hand),
        qtyReserved: Number(item.qty_reserved),
        qtyAvailable: Number(item.qty_available),
        updatedAt: item.updated_at.toISOString(),
      };
    });

    const summary = summaries[0];
    const totalPages = Math.ceil(total / limit) || 1;
    return {
      summary: {
        totalWarehouseStock: Number(summary.stock),
        totalReserved: Number(summary.reserved),
        totalAvailable: Number(summary.available),
        totalSkus: Number(summary.skus),
        totalLots: Number(summary.lots),
        expiring3DaysCount: Number(summary.exp3),
        expiring7DaysCount: Number(summary.exp7),
        expiredCount: Number(summary.expired),
      },
      items: processedItems,
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }

  /**
   * BE-34: API Báo cáo Truy xuất Lịch sử thẻ kho & Sổ chi tiết hàng hóa
   */
  async getStockLedgerHistory(query: StockLedgerHistoryQueryDto) {
    this.validateDates(query);
    const warehouse =
      query.warehouseId === undefined
        ? null
        : await this.prisma.warehouses.findUnique({
            where: { id: BigInt(query.warehouseId) },
          });
    if (query.warehouseId !== undefined && !warehouse) {
      throw new NotFoundException(
        `Nhà kho #${query.warehouseId} không tồn tại`,
      );
    }

    const where = this.ledgerHistoryWhere(query);

    const page = query.page || PAGINATION.FIRST_PAGE;
    const limit = query.limit || PAGINATION.DEFAULT_PAGE_SIZE;
    const skip = (page - 1) * limit;

    const [total, rawEntries, incoming, outgoing] = await Promise.all([
      this.prisma.stock_ledger.count({ where }),
      this.prisma.stock_ledger.findMany({
        where,
        include: {
          location: true,
          warehouse: true,
          sku: true,
          lot: true,
          movement_type: true,
          reference_type: true,
        },
        orderBy: [{ created_at: SORT_ORDER.DESC }, { id: SORT_ORDER.DESC }],
        skip,
        take: limit,
      }),
      this.prisma.stock_ledger.aggregate({
        where: { AND: [where, { qty_change: { gt: 0 } }] },
        _sum: { qty_change: true },
      }),
      this.prisma.stock_ledger.aggregate({
        where: { AND: [where, { qty_change: { lt: 0 } }] },
        _sum: { qty_change: true },
      }),
    ]);
    const inDecimal = incoming._sum.qty_change ?? new Prisma.Decimal(0);
    const outDecimal = (
      outgoing._sum.qty_change ?? new Prisma.Decimal(0)
    ).negated();
    const totalInQuantity = inDecimal.toNumber(),
      totalOutQuantity = outDecimal.toNumber();
    const netMovement = inDecimal.minus(outDecimal).toNumber();
    const totalPages = Math.ceil(total / limit) || 1;

    const entries = rawEntries.map((e) => ({
      id: Number(e.id),
      transactionGroupId: e.transaction_group_id,
      entryKey: e.entry_key,
      warehouseId: Number(e.warehouse_id),
      location: {
        id: Number(e.location.id),
        code: e.location.code,
        fullPath: e.location.full_path,
      },
      sku: {
        id: Number(e.sku.id),
        skuCode: e.sku.sku_code,
        name: e.sku.name,
      },
      lot: e.lot
        ? {
            id: Number(e.lot.id),
            lotNo: e.lot.lot_no,
            expiryDate: e.lot.expiry_date
              ? e.lot.expiry_date.toISOString()
              : null,
          }
        : null,
      movementType: {
        code: e.movement_type.code,
        name: e.movement_type.name,
        direction: e.movement_type.direction,
      },
      referenceType: e.reference_type
        ? {
            code: e.reference_type.code,
            name: e.reference_type.name,
          }
        : null,
      referenceId: e.reference_id,
      referenceLineId: e.reference_line_id,
      reversalOfId: e.reversal_of_id?.toString() ?? null,
      qtyChange: Number(e.qty_change),
      qtyBefore: Number(e.qty_before),
      qtyAfter: Number(e.qty_after),
      note: e.note || null,
      createdAt: e.created_at.toISOString(),
      createdBy: Number(e.created_by),
    }));

    return {
      summary: {
        totalEntries: total,
        totalInQuantity,
        totalOutQuantity,
        netMovement,
      },
      entries,
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }
  private ledgerHistoryWhere(query: StockLedgerHistoryQueryDto) {
    const warehouseFilter = listWarehouseFilter(this.prisma, query.warehouseId);
    const where: Prisma.stock_ledgerWhereInput = {
      ...warehouseFilter,
    };

    if (query.skuId) {
      where.sku_id = BigInt(query.skuId);
    }
    if (query.lotId) {
      where.lot_id = BigInt(query.lotId);
    }
    if (query.locationId) {
      where.location_id = BigInt(query.locationId);
    }
    if (query.movementTypeCode) {
      where.movement_type = { code: query.movementTypeCode };
    }
    if (query.referenceTypeCode) {
      where.reference_type = { code: query.referenceTypeCode };
    }
    if (query.referenceId) {
      where.reference_id = {
        contains: query.referenceId,
        mode: QUERY_MODE.INSENSITIVE,
      };
    }
    if (query.fromDate || query.toDate)
      where.created_at = dateFilter(query as OperationQueryDto);
    if (query.transactionType === LEDGER_TRANSACTION_TYPE.RETURN) {
      where.reference_type = { code: REFERENCE_TYPE.CUSTOMER_RETURN };
      where.movement_type = { code: MOVEMENT_TYPE.RETURN_IN };
    }
    if (query.search) {
      const searchTerm = query.search.trim();
      where.OR = [
        { entry_key: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE } },
        {
          reference_id: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE },
        },
        { note: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE } },
        {
          sku: {
            sku_code: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE },
          },
        },
        {
          location: {
            code: { contains: searchTerm, mode: QUERY_MODE.INSENSITIVE },
          },
        },
      ];
    }

    return where;
  }

  async exportLedgerCsv(query: StockLedgerHistoryQueryDto) {
    this.validateDates(query);
    const where = this.ledgerHistoryWhere(query);
    return this.prisma.$transaction(
      async (tx) => {
        const total = await tx.stock_ledger.count({ where });
        assertExportSize(total);
        const rows: Array<Array<string | number | null>> = [];
        let cursor: bigint | undefined;
        for (;;) {
          const items = await tx.stock_ledger.findMany({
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
              movement_type: true,
              reference_type: true,
            },
          });
          for (const item of items)
            rows.push([
              item.id.toString(),
              item.created_at.toISOString(),
              item.warehouse.code,
              item.sku.sku_code,
              item.location.full_path ?? item.location.code,
              item.lot?.lot_no ?? null,
              item.sku.sku_uoms[0]?.uom.code ?? null,
              item.movement_type.code,
              item.reference_type?.code ?? null,
              item.reference_id,
              item.qty_before.toString(),
              item.qty_change.toString(),
              item.qty_after.toString(),
              item.note,
            ]);
          if (items.length < 1000) break;
          cursor = items[items.length - 1].id;
        }
        return {
          fileName: 'the-kho.csv',
          total,
          content: csvDocument(
            [
              'ID',
              'Thời điểm',
              'Kho',
              'SKU',
              'Vị trí',
              'Lô',
              'UOM',
              'Biến động',
              'Loại chứng từ',
              'Chứng từ',
              'Trước',
              'Thay đổi',
              'Sau',
              'Ghi chú',
            ],
            rows,
            [10, 11, 12],
          ),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: 30000,
      },
    );
  }

  private inventorySqlWhere(query: InventoryVisualQueryDto) {
    const parts = [
      listWarehouseSql(this.prisma, query.warehouseId, 'i.warehouse_id'),
    ];
    if (query.locationId)
      parts.push(Prisma.sql`i.location_id = ${BigInt(query.locationId)}`);
    if (query.skuId) parts.push(Prisma.sql`i.sku_id = ${BigInt(query.skuId)}`);
    if (query.search) {
      const search = `%${query.search.trim().replace(/[\\%_]/g, '\\$&')}%`;
      parts.push(
        Prisma.sql`(s.sku_code ILIKE ${search} OR s.name ILIKE ${search} OR p.code ILIKE ${search} OR p.full_path ILIKE ${search} OR l.lot_no ILIKE ${search})`,
      );
    }
    return Prisma.join(parts, ' AND ');
  }
}
