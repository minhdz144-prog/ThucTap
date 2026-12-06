import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OperationsCoreService } from '../operations/operations-core.service';
import { OutboundReturnsService } from './outbound-returns.service';
import { ReceiveReturnDto, ReturnDisposition } from './dto/receive-return.dto';
import { parseReturnMetadata } from './return-metadata';

describe('Returns without additional tables', () => {
  const make = () => {
    const rows: any[] = [];
    const codes = new Map<bigint, string>();
    const order = {
      id: 8n,
      warehouse_id: 1n,
      order_no: 'SO-1',
      status: 'SHIPPED',
      items: [
        {
          id: 10n,
          sku_id: 20n,
          sku: { sku_code: 'APPLE' },
          allocations: [
            {
              shipped_quantity: new Prisma.Decimal(5),
              inventory: { lot_id: 30n, lot: { lot_no: 'L1' } },
            },
          ],
        },
      ],
    };
    const quota = jest.fn().mockResolvedValue([]);
    const tx = {
      $queryRaw: jest
        .fn()
        .mockImplementation((sql) =>
          sql.join('').includes('SUM(r.qty_change)') ? quota() : [],
        ),
      warehouses: {
        findUnique: jest.fn().mockResolvedValue({ id: 1n, status: 'ACTIVE' }),
      },
      cycle_count_location_locks: { findMany: jest.fn().mockResolvedValue([]) },
      outbound_orders: { findFirst: jest.fn().mockResolvedValue(order) },
      locations: {
        findUnique: jest.fn().mockImplementation(({ where }) => ({
          id: where.id,
          warehouse_id: where.id === 4n ? 2n : 1n,
          is_active: where.id !== 5n,
          location_type: 'BIN',
          purpose:
            where.id === 3n ? 'QC' : where.id === 2n ? 'DAMAGED' : 'STORAGE',
        })),
      },
      skus: {
        findUnique: jest.fn().mockResolvedValue({ id: 20n, status: 'ACTIVE' }),
      },
      lots: {
        findUnique: jest.fn().mockResolvedValue({
          id: 30n,
          sku_id: 20n,
          status: 'ACTIVE',
          expiry_date: new Date('2099-01-01'),
        }),
      },
      reference_types: { upsert: jest.fn().mockResolvedValue({ id: 7n }) },
      movement_types: {
        upsert: jest.fn().mockImplementation(({ create }) => {
          const found =
            [...codes].find(([, code]) => code === create.code)?.[0] ??
            BigInt(codes.size + 1);
          codes.set(found, create.code);
          return { id: found };
        }),
      },
      stock_ledger: {
        findMany: jest.fn().mockImplementation(() => rows),
        groupBy: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    const record = jest.fn().mockImplementation(async (_tx, input) => {
      const row = {
        id: BigInt(rows.length + 1),
        warehouse_id: input.warehouseId,
        sku_id: input.skuId,
        lot_id: input.lotId,
        location_id: input.locationId,
        reference_id: input.referenceId,
        reference_line_id: input.referenceLineId,
        movement_type_id: input.movementTypeId,
        reference_type_id: input.referenceTypeId,
        entry_key: input.entryKey,
        movement_type: { code: codes.get(input.movementTypeId) },
        transaction_group_id: input.transactionGroupId,
        qty_change: new Prisma.Decimal(input.qtyChange),
        reversal_of_id: input.reversalOfId ?? null,
        note: input.note,
        sku: { sku_code: 'APPLE' },
        lot: { lot_no: 'L1' },
        location: { code: `BIN-${input.locationId}` },
        created_by: 90n,
        creator: { username: 'tester' },
        created_at: new Date('2026-10-07T03:00:00Z'),
      };
      rows.push(row);
      return { ledger: row };
    });
    const ledger = {
      recordMovementInTransaction: record,
      recordDualMovementInTransaction: jest
        .fn()
        .mockImplementation(async (tx, out, inc) => {
          await record(tx, out);
          await record(tx, inc);
        }),
    };
    const prisma = {
      ...tx,
      currentWarehouseScope: jest.fn(),
      currentActorId: jest.fn().mockReturnValue(90n),
      withActor: jest.fn((_actor, op) => op(tx)),
    };
    const core = new OperationsCoreService(
      prisma as any,
      ledger as any,
      {} as any,
    );
    const dto: ReceiveReturnDto = {
      warehouseId: 1,
      returnNo: 'RET-1',
      originalOrderNo: 'SO-1',
      returnReason: 'Damaged packaging',
      note: 'Visual inspection passed',
      items: [
        {
          skuId: 20,
          lotId: 30,
          returnedQuantity: 3,
          targetLocationId: 1,
          disposition: ReturnDisposition.RESTOCK,
        },
      ],
    };
    return {
      quota,
      service: new OutboundReturnsService(core),
      tx,
      rows,
      record,
      dto,
      order,
    };
  };
  it('persists source line, shared group, exact quantities and inspection note', async () => {
    const { service, dto, rows } = make();
    dto.items.push({
      ...dto.items[0],
      returnedQuantity: 1,
      disposition: ReturnDisposition.DAMAGED,
      targetLocationId: 2,
    });
    const result = await service.receive(dto);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.transaction_group_id)).size).toBe(1);
    expect(
      rows.every(
        (r) => r.reference_line_id === '10' && r.entry_key.length < 100,
      ),
    ).toBe(true);
    expect(result.note).toBe(dto.note);
    expect(result.originalOrderNo).toBe('SO-1');
  });
  it('replays a receipt before quota and rejects changed content with the same number', async () => {
    const { service, dto, record, tx } = make();
    await service.receive(dto);
    tx.stock_ledger.count.mockResolvedValue(1);
    expect((await service.receive(dto)).replayed).toBe(true);
    expect(record).toHaveBeenCalledTimes(1);
    await expect(
      service.receive({ ...dto, returnReason: 'different' }),
    ).rejects.toThrow(ConflictException);
  });
  it('aggregates repeated items before checking the remaining shipped quantity', async () => {
    const { service, dto, record } = make();
    dto.items.push({ ...dto.items[0] });
    await expect(service.receive(dto)).rejects.toThrow(BadRequestException);
    expect(record).not.toHaveBeenCalled();
  });
  it('subtracts previous receipts from the quota', async () => {
    const { service, dto, quota } = make();
    quota.mockResolvedValue([
      {
        reference_line_id: '10',
        sku_id: 20n,
        lot_id: 30n,
        qty_change: new Prisma.Decimal(3),
      },
    ]);
    await expect(service.receive(dto)).rejects.toThrow('tổng trả vượt');
  });
  it.each([
    ['unshipped', 0],
    ['wrong lot', 1],
    ['wrong warehouse', 2],
    ['inactive BIN', 3],
    ['wrong purpose', 4],
  ])('rejects %s', async (_label, index) => {
    const { service, dto, order, record } = make();
    if (index === 0) order.status = 'DRAFT';
    if (index === 1) dto.items[0].lotId = 99;
    if (index === 2) dto.items[0].targetLocationId = 4;
    if (index === 3) dto.items[0].targetLocationId = 5;
    if (index === 4) dto.items[0].targetLocationId = 3;
    await expect(service.receive(dto)).rejects.toThrow(BadRequestException);
    expect(record).not.toHaveBeenCalled();
  });
  it('requires an explicit original line when the SKU and lot match multiple order lines', async () => {
    const { service, dto, order } = make();
    order.items.push({ ...order.items[0], id: 11n });
    await expect(service.receive(dto)).rejects.toThrow('cần orderLineId');
    dto.items[0].orderLineId = '10';
    expect((await service.receive(dto)).items[0].orderLineId).toBe('10');
  });
  it('blocks unlinked legacy data instead of inventing a source order', async () => {
    const { service, dto, tx, record } = make();
    tx.stock_ledger.count.mockResolvedValue(1);
    await expect(service.receive(dto)).rejects.toThrow(ConflictException);
    expect(record).not.toHaveBeenCalled();
    expect(parseReturnMetadata('Hàng trả lại (RESTOCK): old note')).toBeNull();
  });
  it('processes partial QC, replays it, rejects excess and preserves intake quota', async () => {
    const { service, dto, rows } = make();
    dto.items[0].disposition = ReturnDisposition.QC_PENDING;
    dto.items[0].targetLocationId = 3;
    const receipt = await service.receive(dto);
    const qc = {
      warehouseId: 1,
      operationNo: 'QC-1',
      items: [
        {
          receiptEntryId: receipt.items[0].receiptEntryId,
          quantity: 2,
          disposition: ReturnDisposition.RESTOCK,
          targetLocationId: 1,
        },
      ],
    };
    expect((await service.qc('RET-1', qc)).items[0].qcRemainingQuantity).toBe(
      1,
    );
    expect(
      (
        await service.qc('RET-1', {
          ...qc,
          items: [
            {
              targetLocationId: qc.items[0].targetLocationId,
              disposition: qc.items[0].disposition,
              quantity: qc.items[0].quantity,
              receiptEntryId: qc.items[0].receiptEntryId,
            },
          ],
        })
      ).replayed,
    ).toBe(true);
    expect(
      rows.filter((r) => r.movement_type.code === 'RETURN_IN'),
    ).toHaveLength(1);
    expect(
      rows
        .slice(1)
        .reduce((sum, r) => sum.plus(r.qty_change), new Prisma.Decimal(0))
        .isZero(),
    ).toBe(true);
    await expect(
      service.qc('RET-1', { ...qc, operationNo: 'QC-2' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.reverse('RET-1', {
        warehouseId: 1,
        operationNo: 'REV-1',
        reason: 'mistake',
      }),
    ).rejects.toThrow(ConflictException);
  });
  it('appends exact reversals, keeps the receipt, and replays the reversal safely', async () => {
    const { service, dto, rows } = make();
    await service.receive(dto);
    const body = {
      warehouseId: 1,
      operationNo: 'REV-1',
      reason: 'wrong receipt',
    };
    expect((await service.reverse('RET-1', body)).status).toBe('REVERSED');
    expect(rows[1].reversal_of_id).toBe(rows[0].id);
    expect(rows[1].qty_change.toString()).toBe('-3');
    expect((await service.reverse('RET-1', body)).replayed).toBe(true);
    expect(rows).toHaveLength(2);
    await expect(
      service.reverse('RET-1', { ...body, operationNo: 'REV-2' }),
    ).rejects.toThrow(ConflictException);
  });
  it('destroys only attributed DAMAGED stock with safe retries and never restores return quota', async () => {
    const { service, dto, rows } = make();
    dto.items[0].disposition = ReturnDisposition.DAMAGED;
    dto.items[0].targetLocationId = 2;
    const receipt = await service.receive(dto);
    const body = {
      warehouseId: 1,
      operationNo: 'D-1',
      reason: 'Spoiled',
      items: [{ stockEntryId: receipt.items[0].receiptEntryId, quantity: 2 }],
    };
    expect(
      (await service.destroy('RET-1', body)).items[0].destroyedQuantity,
    ).toBe(2);
    expect((await service.destroy('RET-1', body)).replayed).toBe(true);
    expect(rows).toHaveLength(2);
    expect(rows[1].qty_change.toString()).toBe('-2');
    await expect(
      service.destroy('RET-1', { ...body, operationNo: 'D-2' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.reverse('RET-1', {
        warehouseId: 1,
        operationNo: 'REV',
        reason: 'undo',
      }),
    ).rejects.toThrow(ConflictException);
  });
  it('keeps identically numbered receipts separate across authorized warehouses', async () => {
    const grouped = [
      { reference_id: 'R-1', warehouse_id: 2n },
      { reference_id: 'R-1', warehouse_id: 7n },
    ];
    const entries = [
      { id: 1n, reference_id: 'R-1', warehouse_id: 2n },
      { id: 2n, reference_id: 'R-1', warehouse_id: 7n },
    ];
    const prisma = {
      currentWarehouseScope: () => ({
        kind: 'multiple',
        warehouseIds: [2n, 7n],
      }),
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ total: 2n }])
        .mockResolvedValueOnce(grouped),
      stock_ledger: { findMany: jest.fn().mockResolvedValue(entries) },
    };
    const service = new OutboundReturnsService({
      prisma,
    } as unknown as OperationsCoreService);
    const view = jest
      .spyOn(service as any, 'view')
      .mockImplementation((rows: any[]) => rows.map((row) => row.id));
    const result = await service.list({ page: 1, limit: 10 });
    expect(result.items).toEqual([[1n], [2n]]);
    expect(view).toHaveBeenCalledTimes(2);
    expect(
      prisma.stock_ledger.findMany.mock.calls[0][0].where.warehouse_id,
    ).toEqual({ in: [2n, 7n] });
    expect(prisma.$queryRaw.mock.calls[0][0].join('')).toContain(
      'GROUP BY reference_id, warehouse_id',
    );
  });
});
