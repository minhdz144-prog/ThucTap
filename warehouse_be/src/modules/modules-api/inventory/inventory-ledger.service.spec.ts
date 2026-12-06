import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { RecordStockMovementDto } from './dto/record-stock-movement.dto';
import { InventoryLedgerService } from './inventory-ledger.service';
import { InventoryLedgerTransaction } from './types/inventory-ledger.types';

const makeLedger = (
  overrides: Partial<Prisma.stock_ledgerGetPayload<Record<string, never>>> = {},
): Prisma.stock_ledgerGetPayload<Record<string, never>> =>
  ({
    id: 30n,
    transaction_group_id: 'd7b8e4bb-4bad-4c6f-9d8f-4c9ef80b8c3b',
    entry_key: 'receipt:1:1:IN',
    warehouse_id: 1n,
    location_id: 2n,
    sku_id: 3n,
    lot_id: null,
    movement_type_id: 4n,
    reference_type_id: 5n,
    reference_id: 'GRN-1',
    reference_line_id: '1',
    qty_change: new Prisma.Decimal('0.3'),
    qty_before: new Prisma.Decimal('0'),
    qty_after: new Prisma.Decimal('0.3'),
    reversal_of_id: null,
    note: null,
    created_at: new Date('2026-10-05T00:00:00.000Z'),
    created_by: 90n,
    ...overrides,
  }) as Prisma.stock_ledgerGetPayload<Record<string, never>>;

const makeInventory = (
  overrides: Partial<Prisma.inventoryGetPayload<Record<string, never>>> = {},
): Prisma.inventoryGetPayload<Record<string, never>> =>
  ({
    id: 40n,
    warehouse_id: 1n,
    location_id: 2n,
    sku_id: 3n,
    lot_id: null,
    qty_on_hand: new Prisma.Decimal('0.3'),
    qty_reserved: new Prisma.Decimal('0'),
    qty_available: new Prisma.Decimal('0.3'),
    version: 0,
    created_at: new Date('2026-10-05T00:00:00.000Z'),
    created_by: 90n,
    updated_at: new Date('2026-10-05T00:00:00.000Z'),
    updated_by: 90n,
    ...overrides,
  }) as Prisma.inventoryGetPayload<Record<string, never>>;

const makeInput = (
  overrides: Partial<RecordStockMovementDto> = {},
): RecordStockMovementDto => ({
  entryKey: 'receipt:1:1:IN',
  warehouseId: 1n,
  locationId: 2n,
  skuId: 3n,
  lotId: null,
  movementTypeId: 4n,
  referenceTypeId: 5n,
  referenceId: 'GRN-1',
  referenceLineId: '1',
  qtyChange: '0.3',
  reversalOfId: null,
  note: null,
  ...overrides,
});

const makeTransaction = () => {
  const mocks = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    cycle_count_location_locks: { findMany: jest.fn().mockResolvedValue([]) },
    stock_ledger: {
      findUnique: jest.fn(async () => null as unknown),
      create: jest.fn(async () => makeLedger() as unknown),
    },
    warehouses: {
      findUnique: jest.fn(
        async () => ({ id: 1n, status: 'ACTIVE' }) as unknown,
      ),
    },
    locations: {
      findUnique: jest.fn(
        async () =>
          ({
            id: 2n,
            warehouse_id: 1n,
            location_type: 'BIN',
            is_active: true,
          }) as unknown,
      ),
    },
    skus: {
      findUnique: jest.fn(
        async () => ({ id: 3n, is_lot_tracked: false }) as unknown,
      ),
    },
    lots: {
      findUnique: jest.fn(async () => null as unknown),
    },
    movement_types: {
      findUnique: jest.fn(
        async () => ({ id: 4n, direction: 'IN', is_active: true }) as unknown,
      ),
    },
    reference_types: {
      findUnique: jest.fn(async () => ({ id: 5n, is_active: true }) as unknown),
    },
    inventory: {
      findFirst: jest.fn(async () => null as unknown),
      findUnique: jest.fn(async () => null as unknown),
      create: jest.fn(async () => makeInventory() as unknown),
      update: jest.fn(async (args: unknown) => {
        void args;
        return makeInventory() as unknown;
      }),
    },
  };

  return {
    mocks,
    tx: mocks as unknown as InventoryLedgerTransaction,
  };
};

describe('InventoryLedgerService', () => {
  const context = { actorId: 9007199254740993n };

  it('blocks generic ledger writes in counted locations before changing inventory', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.cycle_count_location_locks.findMany.mockResolvedValue([
      { location_id: 2n },
    ] as never);
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);
    await expect(
      service.recordMovementInTransaction(tx, makeInput(), context),
    ).rejects.toThrow(ConflictException);
    expect(mocks.inventory.create).not.toHaveBeenCalled();
    expect(mocks.stock_ledger.create).not.toHaveBeenCalled();
  });

  it('allows the exact pending cycle adjustment through its own location lock', async () => {
    const { mocks, tx } = makeTransaction();
    const adjustment = {
      id: 5n,
      status: 'PENDING',
      cycle_count: {
        id: 8n,
        status: 'PENDING_APPROVAL',
        warehouse_id: 1n,
        created_by: 90n,
        items: [
          {
            id: 10n,
            location_id: 2n,
            sku_id: 3n,
            lot_id: null,
            variance: new Prisma.Decimal('0.3'),
          },
        ],
      },
    };
    (tx as any).inventory_adjustments = {
      findUnique: jest.fn().mockResolvedValue(adjustment),
    };
    mocks.reference_types.findUnique.mockResolvedValue({
      id: 5n,
      is_active: true,
      code: 'ADJUSTMENT',
    });
    mocks.movement_types.findUnique.mockResolvedValue({
      id: 4n,
      direction: 'IN',
      is_active: true,
      code: 'ADJUST_IN',
    });
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);
    await service.recordMovementInTransaction(
      tx,
      makeInput({
        referenceId: '5',
        referenceLineId: '10',
        entryKey: 'CYCLE_COUNT_ADJUST:8:10',
      }),
      context,
    );
    expect(mocks.cycle_count_location_locks.findMany).toHaveBeenCalledWith({
      where: { location_id: { in: [2n] }, cycle_count_id: { not: 8n } },
      select: { location_id: true },
    });
    expect(mocks.stock_ledger.create).toHaveBeenCalledTimes(1);
  });

  it('does not grant a freeze exemption to arbitrary movement types using adjustment references', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.reference_types.findUnique.mockResolvedValue({
      id: 5n,
      is_active: true,
      code: 'ADJUSTMENT',
    });
    mocks.movement_types.findUnique.mockResolvedValue({
      id: 4n,
      direction: 'IN',
      is_active: true,
      code: 'RETURN_IN',
    });
    mocks.cycle_count_location_locks.findMany.mockResolvedValue([
      { location_id: 2n },
    ] as never);
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);
    await expect(
      service.recordMovementInTransaction(
        tx,
        makeInput({
          referenceId: '5',
          referenceLineId: '10',
          entryKey: 'CYCLE_COUNT_ADJUST:8:10',
        }),
        context,
      ),
    ).rejects.toThrow(ConflictException);
    expect(mocks.inventory.create).not.toHaveBeenCalled();
  });

  it('records an IN movement with exact decimal arithmetic in the caller transaction', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.inventory.findFirst.mockResolvedValue(
      makeInventory({
        qty_on_hand: new Prisma.Decimal('0.1'),
        qty_reserved: new Prisma.Decimal('0'),
      }),
    );
    mocks.inventory.update.mockResolvedValue(
      makeInventory({ qty_on_hand: new Prisma.Decimal('0.3') }),
    );
    mocks.stock_ledger.create.mockResolvedValue(
      makeLedger({
        qty_before: new Prisma.Decimal('0.1'),
        qty_after: new Prisma.Decimal('0.3'),
      }),
    );
    const prisma = {
      withActor: jest.fn(),
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService;
    const service = new InventoryLedgerService(prisma);

    const result = await service.recordMovementInTransaction(
      tx,
      makeInput({ qtyChange: '0.2' }),
      context,
    );

    expect(result.ledger.qty_after).toEqual(new Prisma.Decimal('0.3'));
    expect(result.inventory?.qty_on_hand).toEqual(new Prisma.Decimal('0.3'));
    expect(mocks.inventory.findFirst).toHaveBeenCalledWith({
      where: { location_id: 2n, sku_id: 3n, lot_id: null },
    });
    expect(mocks.inventory.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 40n, version: 0 },
        data: expect.objectContaining({
          qty_on_hand: new Prisma.Decimal('0.3'),
          version: { increment: 1 },
          updated_by: context.actorId,
        }),
      }),
    );
    expect(mocks.stock_ledger.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          qty_before: new Prisma.Decimal('0.1'),
          qty_after: new Prisma.Decimal('0.3'),
          created_by: context.actorId,
        }),
      }),
    );
    expect(prisma.withActor).not.toHaveBeenCalled();
  });

  it('rejects an optimistic update when the inventory version is stale', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.inventory.findFirst.mockResolvedValue(
      makeInventory({
        qty_on_hand: new Prisma.Decimal('1'),
        version: 7,
      }),
    );
    mocks.inventory.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Record to update not found', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    await expect(
      service.recordMovementInTransaction(
        tx,
        makeInput({ qtyChange: '0.2' }),
        context,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(mocks.inventory.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 40n, version: 7 } }),
    );
    expect(mocks.stock_ledger.create).not.toHaveBeenCalled();
  });

  it('rejects a concurrent first insert instead of writing a duplicate balance', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.inventory.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    await expect(
      service.recordMovementInTransaction(tx, makeInput(), context),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(mocks.inventory.create).toHaveBeenCalledTimes(1);
    expect(mocks.stock_ledger.create).not.toHaveBeenCalled();
  });

  it('records an OUT movement and rejects an insufficient balance', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.movement_types.findUnique.mockResolvedValue({
      id: 4n,
      direction: 'OUT',
      is_active: true,
    });
    mocks.inventory.findFirst.mockResolvedValue(
      makeInventory({
        qty_on_hand: new Prisma.Decimal('0.3'),
        qty_reserved: new Prisma.Decimal('0'),
      }),
    );
    mocks.stock_ledger.create.mockResolvedValue(
      makeLedger({ qty_change: new Prisma.Decimal('-0.1') }),
    );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    const result = await service.recordMovementInTransaction(
      tx,
      makeInput({ qtyChange: '-0.1' }),
      context,
    );
    expect(result.ledger.qty_change).toEqual(new Prisma.Decimal('-0.1'));

    mocks.inventory.findFirst.mockResolvedValue(
      makeInventory({
        qty_on_hand: new Prisma.Decimal('0.3'),
        qty_reserved: new Prisma.Decimal('0.1'),
      }),
    );
    await expect(
      service.recordMovementInTransaction(
        tx,
        makeInput({ qtyChange: '-0.3' }),
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['IN with a negative delta', 'IN', '-0.1'],
    ['OUT with a positive delta', 'OUT', '0.1'],
    ['EITHER with a zero delta', 'EITHER', '0'],
  ])('rejects %s', async (_label, direction, qtyChange) => {
    const { mocks, tx } = makeTransaction();
    mocks.movement_types.findUnique.mockResolvedValue({
      id: 4n,
      direction,
      is_active: true,
    });
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    await expect(
      service.recordMovementInTransaction(
        tx,
        makeInput({ qtyChange }),
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mocks.inventory.create).not.toHaveBeenCalled();
    expect(mocks.stock_ledger.create).not.toHaveBeenCalled();
  });

  it('accepts either-sign movement types and rejects quantities outside DECIMAL(18,4)', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.movement_types.findUnique.mockResolvedValue({
      id: 4n,
      direction: 'EITHER',
      is_active: true,
    });
    mocks.inventory.findFirst.mockResolvedValue(
      makeInventory({
        qty_on_hand: new Prisma.Decimal('1'),
        qty_reserved: new Prisma.Decimal('0'),
      }),
    );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    await service.recordMovementInTransaction(
      tx,
      makeInput({ qtyChange: '-0.0001' }),
      context,
    );
    mocks.inventory.findFirst.mockResolvedValue(
      makeInventory({
        qty_on_hand: new Prisma.Decimal('0.3'),
        qty_reserved: new Prisma.Decimal('0'),
      }),
    );
    await service.recordMovementInTransaction(
      tx,
      makeInput({ entryKey: 'either-positive', qtyChange: '0.0001' }),
      context,
    );
    await expect(
      service.recordMovementInTransaction(
        tx,
        makeInput({ qtyChange: '0.00001' }),
        context,
      ),
    ).rejects.toThrow();
  });

  it('preserves reserved quantity and never writes qty_available', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.movement_types.findUnique.mockResolvedValue({
      id: 4n,
      direction: 'OUT',
      is_active: true,
    });
    mocks.inventory.findFirst.mockResolvedValue(
      makeInventory({
        qty_on_hand: new Prisma.Decimal('4'),
        qty_reserved: new Prisma.Decimal('1'),
      }),
    );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    await service.recordMovementInTransaction(
      tx,
      makeInput({ qtyChange: '-2' }),
      context,
    );

    const updateCall = mocks.inventory.update.mock.calls[0]?.[0] as
      | { data: Record<string, unknown> }
      | undefined;
    const updateData = updateCall?.data;
    expect(updateData).not.toHaveProperty('qty_reserved');
    expect(updateData).not.toHaveProperty('qty_available');
  });

  it('returns an idempotent replay without inventing a current inventory snapshot', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.stock_ledger.findUnique.mockResolvedValue(makeLedger());
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    const result = await service.recordMovementInTransaction(
      tx,
      makeInput(),
      context,
    );

    expect(result.replayed).toBe(true);
    expect(result.inventory).toBeNull();
    expect(result.ledger.id).toBe(30n);
    expect(mocks.inventory.create).not.toHaveBeenCalled();
    expect(mocks.inventory.update).not.toHaveBeenCalled();
    expect(mocks.stock_ledger.create).not.toHaveBeenCalled();
  });

  it('rejects reusing an entry key with a different business payload', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.stock_ledger.findUnique.mockResolvedValue(makeLedger());
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    await expect(
      service.recordMovementInTransaction(
        tx,
        makeInput({ qtyChange: '0.4' }),
        context,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('validates a reversal against the original ledger entry', async () => {
    const { mocks, tx } = makeTransaction();
    mocks.stock_ledger.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(makeLedger());
    mocks.movement_types.findUnique.mockResolvedValue({
      id: 4n,
      direction: 'OUT',
      is_active: true,
    });
    mocks.inventory.findFirst.mockResolvedValue(
      makeInventory({
        qty_on_hand: new Prisma.Decimal('1'),
        qty_reserved: new Prisma.Decimal('0'),
      }),
    );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    await expect(
      service.recordMovementInTransaction(
        tx,
        makeInput({ reversalOfId: 30n, qtyChange: '-0.2' }),
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mocks.inventory.update).not.toHaveBeenCalled();
    expect(mocks.inventory.create).not.toHaveBeenCalled();
    expect(mocks.stock_ledger.create).not.toHaveBeenCalled();
  });

  it('resolves a concurrent entry-key conflict in a fresh actor transaction', async () => {
    const uniqueConflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: 'test' },
    );
    const { mocks, tx } = makeTransaction();
    mocks.stock_ledger.findUnique.mockResolvedValue(makeLedger());
    const withActor = jest
      .fn()
      .mockRejectedValueOnce(uniqueConflict)
      .mockImplementationOnce(
        async (
          _actorId: bigint,
          operation: (
            transaction: InventoryLedgerTransaction,
          ) => Promise<unknown>,
        ) => operation(tx),
      );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
      withActor,
    } as unknown as PrismaService);

    const result = await service.recordMovement(makeInput(), context);

    expect(result.replayed).toBe(true);
    expect(result.inventory).toBeNull();
    expect(withActor).toHaveBeenCalledTimes(2);
    expect(withActor).toHaveBeenNthCalledWith(
      1,
      context.actorId,
      expect.any(Function),
    );
    expect(withActor).toHaveBeenNthCalledWith(
      2,
      context.actorId,
      expect.any(Function),
    );
  });

  it('rejects an invalid location, a mismatched lot, and inactive references', async () => {
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);
    const mismatch = makeTransaction();
    mismatch.mocks.locations.findUnique.mockResolvedValue({
      id: 2n,
      warehouse_id: 8n,
      location_type: 'BIN',
      is_active: true,
    });
    await expect(
      service.recordMovementInTransaction(mismatch.tx, makeInput(), context),
    ).rejects.toBeInstanceOf(BadRequestException);

    const wrongLot = makeTransaction();
    wrongLot.mocks.skus.findUnique.mockResolvedValue({
      id: 3n,
      is_lot_tracked: true,
    });
    wrongLot.mocks.lots.findUnique.mockResolvedValue({ id: 6n, sku_id: 7n });
    await expect(
      service.recordMovementInTransaction(
        wrongLot.tx,
        makeInput({ lotId: 6n }),
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const inactiveReference = makeTransaction();
    inactiveReference.mocks.reference_types.findUnique.mockResolvedValue({
      id: 5n,
      is_active: false,
    });
    await expect(
      service.recordMovementInTransaction(
        inactiveReference.tx,
        makeInput(),
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const nonBinLocation = makeTransaction();
    nonBinLocation.mocks.locations.findUnique.mockResolvedValue({
      id: 2n,
      warehouse_id: 1n,
      location_type: 'RACK',
      is_active: true,
    });
    await expect(
      service.recordMovementInTransaction(
        nonBinLocation.tx,
        makeInput(),
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const inactiveMovement = makeTransaction();
    inactiveMovement.mocks.movement_types.findUnique.mockResolvedValue({
      id: 4n,
      direction: 'IN',
      is_active: false,
    });
    await expect(
      service.recordMovementInTransaction(
        inactiveMovement.tx,
        makeInput(),
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('uses the authenticated actor and caller transaction without nesting', async () => {
    const { tx } = makeTransaction();
    const withActor = jest.fn(
      async (
        actorId: bigint,
        operation: (
          transaction: InventoryLedgerTransaction,
        ) => Promise<unknown>,
      ) => {
        expect(actorId).toBe(context.actorId);
        return operation(tx);
      },
    );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
      withActor,
    } as unknown as PrismaService);

    const result = await service.recordMovement(makeInput(), context);
    expect(result.replayed).toBe(false);
    expect(withActor).toHaveBeenCalledTimes(1);
    expect(withActor).toHaveBeenCalledWith(
      context.actorId,
      expect.any(Function),
    );
  });

  it('requires a positive bigint actor', async () => {
    const { tx } = makeTransaction();
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    await expect(
      service.recordMovementInTransaction(tx, makeInput(), {
        actorId: undefined as unknown as bigint,
      }),
    ).rejects.toThrow();
  });

  it('records reciprocal dual movement with exact zero delta sum and shared transaction_group_id (BR-D-09)', async () => {
    const { mocks, tx } = makeTransaction();
    (mocks.movement_types.findUnique as jest.Mock).mockImplementation(
      async (args?: any) => {
        if (args?.where?.id === 4n)
          return { id: 4n, direction: 'OUT', is_active: true };
        return { id: 8n, direction: 'IN', is_active: true };
      },
    );
    mocks.inventory.findFirst
      .mockResolvedValueOnce(
        makeInventory({
          id: 40n,
          qty_on_hand: new Prisma.Decimal('1.0'),
          location_id: 2n,
        }),
      )
      .mockResolvedValueOnce(null);

    mocks.stock_ledger.create
      .mockResolvedValueOnce(
        makeLedger({ id: 101n, qty_change: new Prisma.Decimal('-0.5') }),
      )
      .mockResolvedValueOnce(
        makeLedger({ id: 102n, qty_change: new Prisma.Decimal('0.5') }),
      );

    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    const outMovement = makeInput({
      entryKey: 'transfer:001:out',
      locationId: 2n,
      movementTypeId: 4n,
      qtyChange: '-0.5',
    });
    const inMovement = makeInput({
      entryKey: 'transfer:001:in',
      locationId: 2n,
      movementTypeId: 8n,
      qtyChange: '0.5',
    });

    const result = await service.recordDualMovementInTransaction(
      tx,
      outMovement,
      inMovement,
      context,
    );

    expect(result.outResult).toBeDefined();
    expect(result.inResult).toBeDefined();
    expect(mocks.stock_ledger.create).toHaveBeenCalledTimes(2);

    const firstCreateData = (mocks.stock_ledger.create.mock.calls[0] as any)[0]
      .data;
    const secondCreateData = (mocks.stock_ledger.create.mock.calls[1] as any)[0]
      .data;

    expect(firstCreateData.qty_change).toEqual(new Prisma.Decimal('-0.5'));
    expect(secondCreateData.qty_change).toEqual(new Prisma.Decimal('0.5'));
    expect(firstCreateData.transaction_group_id).toBeDefined();
    expect(firstCreateData.transaction_group_id).toBe(
      secondCreateData.transaction_group_id,
    );
  });

  it('rejects reciprocal dual movement when quantities do not balance to zero', async () => {
    const { tx } = makeTransaction();
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
    } as unknown as PrismaService);

    const outMovement = makeInput({
      entryKey: 'transfer:unbalanced:out',
      qtyChange: '-0.5',
    });
    const inMovement = makeInput({
      entryKey: 'transfer:unbalanced:in',
      qtyChange: '0.4',
    });

    await expect(
      service.recordDualMovementInTransaction(
        tx,
        outMovement,
        inMovement,
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('resolves actor from RequestContext when context is omitted', async () => {
    const { tx } = makeTransaction();
    const currentActorId = jest.fn().mockReturnValue(777n);
    const withActor = jest.fn(
      async (
        actorId: bigint,
        operation: (
          transaction: InventoryLedgerTransaction,
        ) => Promise<unknown>,
      ) => operation(tx),
    );
    const service = new InventoryLedgerService({
      currentWarehouseScope: jest.fn(),
      currentActorId,
      withActor,
    } as unknown as PrismaService);

    await service.recordMovement(makeInput());

    expect(currentActorId).toHaveBeenCalled();
    expect(withActor).toHaveBeenCalledWith(777n, expect.any(Function));
  });
});
