import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Reflector } from '@nestjs/core';
import { LotDisposalService } from './lot-disposal.service';
import { LotDisposalController } from './lot-disposal.controller';
import { PERMISSION_KEY } from '../../../common/decorators/permission.decorator';

describe('Warehouse-scoped lot disposal', () => {
  const setup = () => {
    const records: any[] = [];
    const stock = {
      id: 3n,
      warehouse_id: 1n,
      location_id: 5n,
      sku_id: 2n,
      lot_id: 4n,
      qty_on_hand: new Prisma.Decimal(10),
      qty_reserved: new Prisma.Decimal(0),
      location: { is_active: true, location_type: 'BIN' },
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      warehouses: {
        findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }),
      },
      stock_ledger: { findMany: jest.fn().mockImplementation(() => records) },
      lots: {
        findUnique: jest.fn().mockResolvedValue({
          id: 4n,
          sku_id: 2n,
          expiry_date: new Date('2026-10-10'),
        }),
      },
      inventory: {
        findUnique: jest.fn().mockResolvedValue(stock),
        findUniqueOrThrow: jest.fn().mockResolvedValue(stock),
        count: jest.fn().mockResolvedValue(1),
        findMany: jest
          .fn()
          .mockResolvedValue([
            { ...stock, lot: { expiry_date: new Date('2026-10-10') } },
          ]),
      },
      reference_types: { upsert: jest.fn().mockResolvedValue({ id: 6n }) },
      movement_types: { upsert: jest.fn().mockResolvedValue({ id: 7n }) },
      cycle_count_location_locks: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const db = {
      ...tx,
      currentWarehouseScope: jest
        .fn()
        .mockReturnValue({ kind: 'selected', warehouseId: 1n }),
      currentActorId: jest.fn().mockReturnValue(9n),
      withActor: jest.fn((_actor, callback) => callback(tx)),
    };
    const ledger = {
      recordMovementInTransaction: jest
        .fn()
        .mockImplementation((_tx, data, context) => {
          const row = {
            ...data,
            id: BigInt(records.length + 1),
            created_by: context.actorId,
          };
          records.push(row);
          return { ledger: row };
        }),
    };
    return {
      service: new LotDisposalService(db as any, ledger as any),
      db,
      tx,
      ledger,
      stock,
      records,
    };
  };
  const payload = () => ({
    warehouseId: 1,
    operationNo: 'DISPOSE-1',
    reason: 'Cận hạn',
    items: [{ inventoryId: 3, quantity: 2.5 }],
  });
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-08T08:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  it('records exact negative quantity, audit actor and a stable ledger key; retries do not write twice', async () => {
    const { service, ledger, records } = setup();
    expect(await service.dispose(4, payload())).toMatchObject({
      replayed: false,
    });
    expect(records[0]).toMatchObject({
      warehouseId: 1n,
      lotId: 4n,
      qtyChange: '-2.5',
      created_by: 9n,
    });
    expect(records[0].entryKey.length).toBeLessThanOrEqual(100);
    expect(await service.dispose(4, payload())).toMatchObject({
      replayed: true,
    });
    expect(ledger.recordMovementInTransaction).toHaveBeenCalledTimes(1);
    await expect(
      service.dispose(4, { ...payload(), reason: 'Changed' }),
    ).rejects.toThrow(ConflictException);
    await expect(service.dispose(5, payload())).rejects.toThrow(
      ConflictException,
    );
  });
  it('rejects another warehouse before starting a transaction', async () => {
    const { service, db } = setup();
    await expect(
      service.dispose(4, { ...payload(), warehouseId: 2 }),
    ).rejects.toThrow(ForbiddenException);
    expect(db.withActor).not.toHaveBeenCalled();
  });
  it('rejects stock belonging to another lot or warehouse', async () => {
    const { service, stock, ledger } = setup();
    stock.lot_id = 20n;
    await expect(service.dispose(4, payload())).rejects.toThrow(
      BadRequestException,
    );
    expect(ledger.recordMovementInTransaction).not.toHaveBeenCalled();
  });
  it.each([1, 10])(
    'blocks reserved/packed stock with reserved quantity %s',
    async (reserved) => {
      const { service, stock, ledger } = setup();
      stock.qty_reserved = new Prisma.Decimal(reserved);
      await expect(service.dispose(4, payload())).rejects.toThrow(
        ConflictException,
      );
      expect(ledger.recordMovementInTransaction).not.toHaveBeenCalled();
    },
  );
  it('validates every row before ledger writes and respects cycle-count locks', async () => {
    const { service, tx, ledger } = setup();
    tx.cycle_count_location_locks.findMany.mockResolvedValue([
      { location_id: 5n },
    ]);
    await expect(service.dispose(4, payload())).rejects.toThrow(
      ConflictException,
    );
    expect(ledger.recordMovementInTransaction).not.toHaveBeenCalled();
  });
  it.each([0, -1, 0.00001, Infinity, NaN, 11])(
    'rejects invalid/excess quantity %s',
    async (quantity) => {
      const { service, ledger } = setup();
      await expect(
        service.dispose(4, {
          ...payload(),
          items: [{ inventoryId: 3, quantity }],
        }),
      ).rejects.toThrow();
      expect(ledger.recordMovementInTransaction).not.toHaveBeenCalled();
    },
  );
  it('rejects healthy lots and accepts expired lots without a status race or scheduler dependency', async () => {
    const { service, tx } = setup();
    tx.lots.findUnique.mockResolvedValueOnce({
      id: 4n,
      expiry_date: new Date('2026-10-12'),
    });
    await expect(service.dispose(4, payload())).rejects.toThrow(
      BadRequestException,
    );
    tx.lots.findUnique.mockResolvedValueOnce({
      id: 4n,
      expiry_date: new Date('2026-10-07'),
      status: 'EXPIRED',
    });
    await expect(service.dispose(4, payload())).resolves.toMatchObject({
      replayed: false,
    });
  });
  it('requires a separate destructive permission while candidates use inventory read', () => {
    const controller = new LotDisposalController(setup().service);
    const reflector = new Reflector();
    expect(reflector.get(PERMISSION_KEY, controller.dispose)).toBe(
      'INVENTORY.DISPOSE',
    );
    expect(reflector.get(PERMISSION_KEY, controller.candidates)).toBe(
      'INVENTORY.READ',
    );
  });
  it('lists only warehouse balances up to the configured near-expiry date with pagination', async () => {
    const { service, tx } = setup();
    const result = await service.candidates({
      warehouseId: 1,
      page: 2,
      pageSize: 5,
    });
    expect(tx.inventory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          warehouse_id: 1n,
          qty_on_hand: { gt: 0 },
          lot: { expiry_date: { lte: new Date('2026-10-11') } },
        },
        skip: 5,
        take: 5,
      }),
    );
    expect(result.items[0].daysToExpiry).toBe(2);
  });
});
