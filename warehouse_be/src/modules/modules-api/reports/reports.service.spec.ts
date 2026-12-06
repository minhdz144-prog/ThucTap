import { ReportsService } from './reports.service';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { OutboundReturnsService } from '../outbound/outbound-returns.service';

describe('reports aggregate warehouse scope', () => {
  let prisma: any;
  let service: ReportsService;
  beforeEach(() => {
    prisma = {
      currentWarehouseScope: () => ({
        kind: 'multiple',
        warehouseIds: [2n, 7n],
      }),
      warehouses: { findUnique: jest.fn() },
      inventory: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      stock_ledger: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { qty_change: null } }),
      },
      $queryRaw: jest.fn().mockResolvedValue([
        {
          stock: 0,
          reserved: 0,
          available: 0,
          skus: 0n,
          lots: 0n,
          exp3: 0n,
          exp7: 0n,
          expired: 0n,
        },
      ]),
    };
    service = new ReportsService(
      prisma as PrismaService,
      {} as OutboundReturnsService,
    );
  });
  it('applies the same allowed warehouses to inventory rows, totals and SQL summaries', async () => {
    await service.getInventoryVisual({ page: 1, limit: 10 });
    const filter = { warehouse_id: { in: [2n, 7n] } };
    expect(prisma.inventory.findMany.mock.calls[0][0].where.AND[0]).toEqual(
      filter,
    );
    expect(prisma.inventory.count.mock.calls[0][0].where.AND[0]).toEqual(
      filter,
    );
    const sql = prisma.$queryRaw.mock.calls[0].find((argument: any) =>
      argument?.text?.includes('i.warehouse_id IN'),
    );
    expect(sql.values).toEqual(expect.arrayContaining([2n, 7n]));
    expect(sql.text).toContain('i.warehouse_id IN');
    expect(prisma.warehouses.findUnique).not.toHaveBeenCalled();
  });
  it('scopes ledger rows and both quantity aggregates; rejects reversed dates', async () => {
    await service.getStockLedgerHistory({ page: 1, limit: 10 });
    const filter = { warehouse_id: { in: [2n, 7n] } };
    expect(prisma.stock_ledger.findMany.mock.calls[0][0].where).toEqual(filter);
    for (const [query] of prisma.stock_ledger.aggregate.mock.calls)
      expect(query.where.AND[0]).toEqual(filter);
    await expect(
      service.getStockLedgerHistory({
        fromDate: '2026-10-08',
        toDate: '2026-10-07',
      }),
    ).rejects.toThrow('fromDate');
  });
});
