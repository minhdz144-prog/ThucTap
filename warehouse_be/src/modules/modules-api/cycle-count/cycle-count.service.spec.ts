import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CycleCountService } from './cycle-count.service';

describe('CycleCountService', () => {
  let service: CycleCountService;
  let prisma: any;
  let ledger: any;
  let tx: any;

  const responseItem = {
    id: 20n,
    inventory_id: 30n,
    location_id: 3n,
    sku_id: 40n,
    lot_id: null,
    system_quantity: new Prisma.Decimal(8),
    system_version: 4,
    counted_quantity: null,
    variance: null,
    location: { id: 3n, code: 'B-01' },
    sku: { sku_code: 'SKU-01', name: 'Widget' },
    lot: null,
  };

  const responseSession = (
    status = 'IN_PROGRESS',
    adjustment: any = null,
    createdBy = 1000n,
  ) => {
    const actor = {
      id: createdBy,
      full_name: 'Nhân viên kiểm kê',
      username: 'counter',
      email: 'counter@example.test',
    };
    return {
      id: 10n,
      warehouse_id: 1n,
      location_id: 1n,
      status,
      created_by: createdBy,
      updated_by: createdBy,
      created_at: new Date('2026-10-05T10:00:00.000Z'),
      updated_at: new Date('2026-10-05T10:00:00.000Z'),
      creator: actor,
      updater: actor,
      location: {
        id: 1n,
        code: 'ZONE-A',
        location_type: 'ZONE',
        full_path: 'ZONE-A',
      },
      items: [responseItem],
      adjustment: adjustment
        ? {
            created_by: createdBy,
            updated_by: createdBy,
            created_at: new Date('2026-10-05T10:00:00.000Z'),
            updated_at: new Date('2026-10-05T10:00:00.000Z'),
            creator: actor,
            updater: actor,
            ...adjustment,
          }
        : null,
    };
  };

  beforeEach(() => {
    ledger = {
      recordMovementInTransaction: jest.fn().mockResolvedValue({}),
    };

    tx = {
      operation_assignments: { findUnique: jest.fn().mockResolvedValue(null) },
      $queryRaw: jest.fn().mockResolvedValue([]),
      warehouses: {
        findUnique: jest.fn().mockResolvedValue({ id: 1n, status: 'ACTIVE' }),
      },
      locations: {
        findFirst: jest.fn().mockResolvedValue({
          id: 1n,
          location_type: 'ZONE',
        }),
        findMany: jest.fn().mockResolvedValue([
          { id: 1n, parent_id: null, location_type: 'ZONE', code: 'ZONE-A' },
          { id: 2n, parent_id: 1n, location_type: 'AISLE', code: 'A-01' },
          { id: 3n, parent_id: 2n, location_type: 'BIN', code: 'B-01' },
        ]),
      },
      cycle_count_location_locks: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 3 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 3 }),
      },
      cycle_count_sessions: {
        create: jest.fn().mockResolvedValue({ id: 10n }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(responseSession()),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({ id: 10n }),
      },
      inventory: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 30n,
            location_id: 3n,
            sku_id: 40n,
            lot_id: null,
            qty_on_hand: new Prisma.Decimal(8),
            version: 4,
          },
        ]),
        findUnique: jest.fn().mockResolvedValue({ version: 4 }),
      },
      cycle_count_items: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue({}),
      },
      inventory_adjustments: {
        create: jest.fn().mockResolvedValue({ id: 50n, status: 'PENDING' }),
        update: jest.fn().mockResolvedValue({ id: 50n, status: 'APPROVED' }),
      },
      reference_types: {
        upsert: jest.fn().mockResolvedValue({ id: 88n }),
      },
      movement_types: {
        upsert: jest
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve({ id: where.code === 'ADJUST_IN' ? 101n : 102n }),
          ),
      },
    };

    prisma = {
      currentWarehouseScope: jest.fn(),
      currentActorId: jest.fn().mockReturnValue(99n),
      withActor: jest.fn((_actorId, operation) => operation(tx)),
      cycle_count_sessions: {
        findFirst: jest.fn(),
      },
    };
    service = new CycleCountService(prisma, ledger);
  });

  it('starts a zone count, snapshots BIN inventory, and locks the scope', async () => {
    const result = await service.start({ warehouseId: '1', locationId: '1' });

    expect(result.status).toBe('IN_PROGRESS');
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      inventoryId: '30',
      systemQuantity: 8,
      systemVersion: 4,
    });
    expect(result).toMatchObject({
      createdBy: '1000',
      createdByName: 'Nhân viên kiểm kê',
      updatedBy: '1000',
      updatedByName: 'Nhân viên kiểm kê',
    });
    expect(tx.cycle_count_location_locks.createMany).toHaveBeenCalledWith({
      data: [1n, 2n, 3n].map((locationId) => ({
        cycle_count_id: 10n,
        location_id: locationId,
        created_by: 99n,
        updated_by: 99n,
      })),
    });
    expect(tx.cycle_count_items.createMany).toHaveBeenCalledWith({
      data: [
        {
          cycle_count_id: 10n,
          inventory_id: 30n,
          location_id: 3n,
          sku_id: 40n,
          lot_id: null,
          system_quantity: new Prisma.Decimal(8),
          system_version: 4,
          created_by: 99n,
          updated_by: 99n,
        },
      ],
    });
  });

  it('creates a pending adjustment when actual quantity differs from the snapshot', async () => {
    tx.cycle_count_sessions.findFirst.mockResolvedValue(responseSession());
    tx.cycle_count_location_locks.findMany.mockResolvedValue([
      { location_id: 3n },
    ]);
    tx.cycle_count_sessions.findUniqueOrThrow.mockResolvedValue(
      responseSession('PENDING_APPROVAL', { id: 50n, status: 'PENDING' }),
    );

    const result = await service.submit('10', {
      warehouseId: '1',
      items: [{ itemId: '20', countedQuantity: 10 }],
    });

    expect(tx.cycle_count_items.update).toHaveBeenCalledWith({
      where: { id: 20n },
      data: expect.objectContaining({
        counted_quantity: new Prisma.Decimal(10),
        variance: new Prisma.Decimal(2),
        updated_by: 99n,
      }),
    });
    expect(tx.inventory_adjustments.create).toHaveBeenCalledWith({
      data: {
        cycle_count_id: 10n,
        status: 'PENDING',
        created_by: 99n,
        updated_by: 99n,
      },
    });
    expect(tx.cycle_count_location_locks.deleteMany).not.toHaveBeenCalled();
    expect(result.status).toBe('PENDING_APPROVAL');
    expect(result.adjustment).toMatchObject({
      id: '50',
      status: 'PENDING',
      createdByName: 'Nhân viên kiểm kê',
      updatedByName: 'Nhân viên kiểm kê',
    });
  });

  it('completes an exact count and releases its location locks', async () => {
    tx.cycle_count_sessions.findFirst.mockResolvedValue(responseSession());
    tx.cycle_count_location_locks.findMany.mockResolvedValue([
      { location_id: 3n },
    ]);
    tx.cycle_count_sessions.findUniqueOrThrow.mockResolvedValue(
      responseSession('COMPLETED'),
    );

    const result = await service.submit('10', {
      warehouseId: '1',
      items: [{ itemId: '20', countedQuantity: 8 }],
    });

    expect(tx.inventory_adjustments.create).not.toHaveBeenCalled();
    expect(tx.cycle_count_location_locks.deleteMany).toHaveBeenCalledWith({
      where: { cycle_count_id: 10n },
    });
    expect(result.status).toBe('COMPLETED');
  });

  it('rejects starting another count while its scope is locked', async () => {
    tx.cycle_count_location_locks.findMany.mockResolvedValueOnce([
      { location_id: 1n },
    ]);

    await expect(
      service.start({ warehouseId: '1', locationId: '1' }),
    ).rejects.toThrow(ConflictException);
    expect(tx.cycle_count_sessions.create).not.toHaveBeenCalled();
  });

  describe('BE-32: Approval & balancing ledger entries', () => {
    it('successfully approves adjustment, writes ADJUST_IN ledger entry, completes session, and unlocks locations', async () => {
      const sessionPending = {
        ...responseSession(
          'PENDING_APPROVAL',
          { id: 50n, status: 'PENDING' },
          555n,
        ),
        items: [
          {
            ...responseItem,
            counted_quantity: new Prisma.Decimal(10),
            variance: new Prisma.Decimal(2),
          },
        ],
      };

      tx.cycle_count_sessions.findUnique.mockResolvedValue(sessionPending);
      tx.cycle_count_location_locks.findMany.mockResolvedValue([
        { location_id: 3n },
      ]);
      tx.cycle_count_sessions.findUniqueOrThrow.mockResolvedValue({
        ...sessionPending,
        status: 'COMPLETED',
        adjustment: { id: 50n, status: 'APPROVED' },
      });

      const result = await service.approve('10');

      expect(result.status).toBe('COMPLETED');
      expect(result.adjustment).toMatchObject({ id: '50', status: 'APPROVED' });

      // Verify ledger was called with ADJUST_IN
      expect(ledger.recordMovementInTransaction).toHaveBeenCalledTimes(1);
      expect(ledger.recordMovementInTransaction).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          warehouseId: 1n,
          locationId: 3n,
          skuId: 40n,
          qtyChange: '2',
          movementTypeId: 101n, // ADJUST_IN
          referenceTypeId: 88n,
          referenceId: '50',
          entryKey: 'CYCLE_COUNT_ADJUST:10:20',
        }),
        { actorId: 99n },
      );

      // Verify adjustment status updated to APPROVED
      expect(tx.inventory_adjustments.update).toHaveBeenCalledWith({
        where: { id: 50n },
        data: expect.objectContaining({ status: 'APPROVED', updated_by: 99n }),
      });

      // Verify session updated to COMPLETED
      expect(tx.cycle_count_sessions.update).toHaveBeenCalledWith({
        where: { id: 10n },
        data: expect.objectContaining({ status: 'COMPLETED', updated_by: 99n }),
      });

      // Verify location locks released
      expect(tx.cycle_count_location_locks.deleteMany).toHaveBeenCalledWith({
        where: { cycle_count_id: 10n },
      });
    });

    it('successfully approves adjustment and writes ADJUST_OUT ledger entry when stock is short', async () => {
      const sessionPending = {
        ...responseSession(
          'PENDING_APPROVAL',
          { id: 50n, status: 'PENDING' },
          555n,
        ),
        items: [
          {
            ...responseItem,
            counted_quantity: new Prisma.Decimal(6),
            variance: new Prisma.Decimal(-2),
          },
        ],
      };

      tx.cycle_count_sessions.findUnique.mockResolvedValue(sessionPending);
      tx.cycle_count_location_locks.findMany.mockResolvedValue([
        { location_id: 3n },
      ]);
      tx.cycle_count_sessions.findUniqueOrThrow.mockResolvedValue({
        ...sessionPending,
        status: 'COMPLETED',
        adjustment: { id: 50n, status: 'APPROVED' },
      });

      await service.approve('10');

      expect(ledger.recordMovementInTransaction).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          qtyChange: '-2',
          movementTypeId: 102n, // ADJUST_OUT
        }),
        { actorId: 99n },
      );
    });

    it('forbids self-approval when approver is the creator of the cycle count', async () => {
      const sessionCreatedByActor = {
        ...responseSession(
          'PENDING_APPROVAL',
          { id: 50n, status: 'PENDING' },
          99n,
        ), // creator = 99n = actorId
        items: [
          {
            ...responseItem,
            variance: new Prisma.Decimal(2),
          },
        ],
      };

      tx.cycle_count_sessions.findUnique.mockResolvedValue(
        sessionCreatedByActor,
      );

      await expect(service.approve('10')).rejects.toThrow(ForbiddenException);
      expect(ledger.recordMovementInTransaction).not.toHaveBeenCalled();
      expect(tx.inventory_adjustments.update).not.toHaveBeenCalled();
    });

    it('rejects approval if cycle count is not in PENDING_APPROVAL status', async () => {
      const sessionInProgress = responseSession('IN_PROGRESS', null, 555n);
      tx.cycle_count_sessions.findUnique.mockResolvedValue(sessionInProgress);

      await expect(service.approve('10')).rejects.toThrow(ConflictException);
      expect(ledger.recordMovementInTransaction).not.toHaveBeenCalled();
    });

    it('rejects approval if inventory version has changed since the count snapshot', async () => {
      const sessionPending = {
        ...responseSession(
          'PENDING_APPROVAL',
          { id: 50n, status: 'PENDING' },
          555n,
        ),
        items: [
          {
            ...responseItem,
            system_version: 4,
            variance: new Prisma.Decimal(2),
          },
        ],
      };

      tx.cycle_count_sessions.findUnique.mockResolvedValue(sessionPending);
      tx.cycle_count_location_locks.findMany.mockResolvedValue([
        { location_id: 3n },
      ]);
      tx.inventory.findUnique.mockResolvedValue({ version: 5 }); // version changed to 5!

      await expect(service.approve('10')).rejects.toThrow(ConflictException);
      expect(ledger.recordMovementInTransaction).not.toHaveBeenCalled();
    });

    it('successfully rejects adjustment, marks REJECTED, and unlocks locations', async () => {
      const sessionPending = {
        ...responseSession(
          'PENDING_APPROVAL',
          { id: 50n, status: 'PENDING' },
          555n,
        ),
      };

      tx.cycle_count_sessions.findUnique.mockResolvedValue(sessionPending);
      tx.cycle_count_sessions.findUniqueOrThrow.mockResolvedValue({
        ...sessionPending,
        status: 'REJECTED',
        adjustment: { id: 50n, status: 'REJECTED' },
      });

      const result = await service.reject('10');

      expect(result.status).toBe('REJECTED');
      expect(tx.inventory_adjustments.update).toHaveBeenCalledWith({
        where: { id: 50n },
        data: expect.objectContaining({ status: 'REJECTED', updated_by: 99n }),
      });
      expect(tx.cycle_count_sessions.update).toHaveBeenCalledWith({
        where: { id: 10n },
        data: expect.objectContaining({ status: 'REJECTED', updated_by: 99n }),
      });
      expect(tx.cycle_count_location_locks.deleteMany).toHaveBeenCalledWith({
        where: { cycle_count_id: 10n },
      });
      expect(ledger.recordMovementInTransaction).not.toHaveBeenCalled();
    });

    it('forbids creator from rejecting their own adjustment', async () => {
      const sessionCreatedByActor = responseSession(
        'PENDING_APPROVAL',
        { id: 50n, status: 'PENDING' },
        99n,
      );
      tx.cycle_count_sessions.findUnique.mockResolvedValue(
        sessionCreatedByActor,
      );

      await expect(service.reject('10')).rejects.toThrow(ForbiddenException);
    });
  });
});
