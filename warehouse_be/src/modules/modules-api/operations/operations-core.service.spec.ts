import { dateFilter, OperationQueryDto } from './dto/operation-query.dto';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OperationsCoreService } from './operations-core.service';
import { MovementTasksService } from './movement-tasks.service';
import { decimal } from './operations-core.service';
describe('Operating document invariants', () => {
  const make = () => {
    const prisma = {
      currentWarehouseScope: jest.fn(() => ({
        kind: 'selected',
        warehouseId: 1n,
      })),
      locations: { findUnique: jest.fn() },
      skus: { findUnique: jest.fn() },
      lots: { findUnique: jest.fn() },
      inventory: { findFirst: jest.fn() },
    };
    const core = new OperationsCoreService(prisma as any, {} as any, {} as any);
    return { prisma, core, movement: new MovementTasksService(core) };
  };
  it('denies document access outside the selected warehouse', () => {
    const { core } = make();
    expect(() => core.scope(2n)).toThrow(ForbiddenException);
  });
  it('requires an active staging BIN belonging to the document warehouse', async () => {
    const { prisma, core } = make();
    prisma.locations.findUnique.mockResolvedValue({
      id: 2n,
      warehouse_id: 1n,
      location_type: 'BIN',
      is_active: true,
      purpose: 'STORAGE',
    });
    await expect(
      core.location(prisma as any, 2n, 1n, 'STAGING'),
    ).rejects.toThrow(BadRequestException);
    prisma.locations.findUnique.mockResolvedValue({
      id: 2n,
      warehouse_id: 2n,
      location_type: 'BIN',
      is_active: true,
      purpose: 'STAGING',
    });
    await expect(
      core.location(prisma as any, 2n, 1n, 'STAGING'),
    ).rejects.toThrow(BadRequestException);
  });
  it('queries null-lot inventory without a compound unique containing null', async () => {
    const { prisma, core } = make();
    await core.inventory(prisma as any, 2n, 3n, null);
    expect(prisma.inventory.findFirst).toHaveBeenCalledWith({
      where: { location_id: 2n, sku_id: 3n, lot_id: null },
    });
  });
  it('rejects lots belonging to another SKU before persisting a movement task', async () => {
    const { prisma, movement } = make();
    prisma.skus.findUnique.mockResolvedValue({
      id: 1n,
      status: 'ACTIVE',
      is_lot_tracked: true,
    });
    prisma.locations.findUnique.mockImplementation(({ where }) => ({
      id: where.id,
      warehouse_id: 1n,
      location_type: 'BIN',
      is_active: true,
    }));
    prisma.lots.findUnique.mockResolvedValue({ id: 8n, sku_id: 9n });
    await expect(
      movement.lines(prisma as any, 'TRANSFER', 1n, [
        { skuId: 1, lotId: 8, fromLocationId: 2, toLocationId: 3, quantity: 1 },
      ]),
    ).rejects.toThrow(BadRequestException);
  });
  it('never silently swaps a non-BIN source or destination', async () => {
    const { prisma, core } = make();
    prisma.locations.findUnique.mockResolvedValue({
      id: 2n,
      warehouse_id: 1n,
      location_type: 'RACK',
      is_active: true,
      purpose: 'STORAGE',
    });
    await expect(core.location(prisma as any, 2n, 1n)).rejects.toThrow(
      BadRequestException,
    );
  });
  it('validates aggregate quantity across repeated movement source lines', async () => {
    const { prisma, movement } = make();
    prisma.skus.findUnique.mockResolvedValue({
      id: 1n,
      status: 'ACTIVE',
      is_lot_tracked: false,
    });
    prisma.locations.findUnique.mockImplementation(({ where }) => ({
      id: where.id,
      warehouse_id: 1n,
      location_type: 'BIN',
      is_active: true,
    }));
    prisma.inventory.findFirst.mockResolvedValue({ qty_available: decimal(5) });
    await expect(
      movement.lines(prisma as any, 'TRANSFER', 1n, [
        { skuId: 1, fromLocationId: 2, toLocationId: 3, quantity: 3 },
        { skuId: 1, fromLocationId: 2, toLocationId: 4, quantity: 3 },
      ]),
    ).rejects.toThrow('Tồn khả dụng ở nguồn không đủ');
  });
});

describe('OperationsCoreService ledger delegation', () => {
  const make = (failIncoming = false) => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      cycle_count_location_locks: { findMany: jest.fn().mockResolvedValue([]) },
      reference_types: { upsert: jest.fn().mockResolvedValue({ id: 7n }) },
      movement_types: {
        upsert: jest.fn().mockImplementation(({ where }) => ({
          id: where.code.endsWith('_OUT') ? 5n : 6n,
        })),
      },
    };
    const ledger = {
      recordMovementInTransaction: jest
        .fn()
        .mockResolvedValueOnce({ ledger: { transaction_group_id: 'group' } }),
    };
    if (failIncoming)
      ledger.recordMovementInTransaction.mockRejectedValueOnce(
        new BadRequestException('Incoming failed'),
      );
    else
      ledger.recordMovementInTransaction.mockResolvedValueOnce({
        ledger: { transaction_group_id: 'group' },
      });
    const core = new OperationsCoreService({} as any, ledger as any, {} as any);
    return {
      tx,
      ledger,
      run: () =>
        core.move(
          tx as any,
          9007199254740993n,
          { warehouseId: 1n, code: 'PUTAWAY', no: 'PA-001', lineId: '1' },
          2n,
          3n,
          4n,
          null,
          decimal('0.4'),
          'PUTAWAY:1:1',
        ),
    };
  };
  it('writes paired legs in the same transaction with one group and stable keys', async () => {
    const { tx, ledger, run } = make();
    await expect(run()).resolves.toBe('group');
    const [outgoing, incoming] = ledger.recordMovementInTransaction.mock
      .calls as any;
    expect(outgoing[0]).toBe(tx);
    expect(incoming[0]).toBe(tx);
    expect(outgoing[1]).toMatchObject({
      qtyChange: '-0.4',
      locationId: 2n,
      entryKey: 'PUTAWAY:1:1:OUT',
    });
    expect(incoming[1]).toMatchObject({
      qtyChange: '0.4',
      locationId: 3n,
      entryKey: 'PUTAWAY:1:1:IN',
      transactionGroupId: outgoing[1].transactionGroupId,
    });
    expect(outgoing[2].actorId).toBe(9007199254740993n);
    expect(incoming[2].actorId).toBe(9007199254740993n);
  });
  it('propagates a rejected incoming leg so the caller transaction rolls back both', async () => {
    const { tx, ledger, run } = make(true);
    await expect(run()).rejects.toThrow('Incoming failed');
    expect(ledger.recordMovementInTransaction).toHaveBeenCalledTimes(2);
    for (const args of ledger.recordMovementInTransaction.mock.calls as any)
      expect(args[0]).toBe(tx);
  });
});

describe('Operating list date boundaries', () => {
  it('includes a complete Vietnam local day for date-only filters', () => {
    expect(
      dateFilter({
        fromDate: '2026-10-06',
        toDate: '2026-10-06',
      } as OperationQueryDto),
    ).toEqual({
      gte: new Date('2026-10-05T17:00:00.000Z'),
      lte: new Date('2026-10-06T16:59:59.999Z'),
    });
    expect(() =>
      dateFilter({
        fromDate: '2026-10-07',
        toDate: '2026-10-06',
      } as OperationQueryDto),
    ).toThrow(BadRequestException);
  });
});
