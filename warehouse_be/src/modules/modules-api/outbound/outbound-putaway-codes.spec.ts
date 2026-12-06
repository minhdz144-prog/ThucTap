import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { OperationsCoreService } from '../operations/operations-core.service';
import { OutboundService } from './outbound.service';
import { OutboundListQueryDto } from './dto/outbound-list-query.dto';
import {
  confirmedPutawayEntries,
  PickingOrder,
  putawayCodesForPicking,
} from './outbound-putaway-codes';

describe('Picking document codes from persisted putaway', () => {
  const created = new Date('2026-10-08T05:00:00Z');
  const earlier = new Date('2026-10-08T04:00:00Z');
  const entry = (reference_id: string, values = {}) => ({
    warehouse_id: 1n,
    location_id: 10n,
    sku_id: 20n,
    lot_id: 30n,
    created_at: earlier,
    reference_id,
    ...values,
  });
  const order = (id = 1n, warehouse_id = 1n, lot_id: bigint | null = 30n) =>
    ({
      id,
      warehouse_id,
      pick_task: {
        id: id + 100n,
        task_no: 'PICK-internal',
        created_at: created,
        items: [{ allocation_id: 50n }],
      },
      items: [
        {
          allocations: [
            {
              id: 50n,
              status: 'STAGED',
              inventory: { location_id: 10n, sku_id: 20n, lot_id },
            },
            {
              id: 51n,
              status: 'RELEASED',
              inventory: { location_id: 11n, sku_id: 20n, lot_id },
            },
            {
              id: 52n,
              status: 'RESERVED',
              inventory: { location_id: 12n, sku_id: 20n, lot_id },
            },
          ],
        },
      ],
    }) as unknown as PickingOrder;
  const ledger = jest.fn();
  const documents = jest.fn();
  const prisma = {
    stock_ledger: { findMany: ledger },
    movement_tasks: { findMany: documents },
    currentWarehouseScope: () => ({ kind: 'selected', warehouseId: 1n }),
    outbound_orders: { findFirst: jest.fn() },
    pick_tasks: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn().mockResolvedValue([]),
    },
  };
  const db = prisma as unknown as PrismaService;
  beforeEach(() => {
    jest.clearAllMocks();
    ledger.mockResolvedValue([]);
    documents.mockResolvedValue([]);
  });
  it('batches source queries, deduplicates real codes and isolates warehouse, bin, SKU, lot and picking time', async () => {
    const entries = [
      entry('PA-TOMATO-01'),
      entry('PA-TOMATO-01'),
      entry('PA-TOMATO-02'),
      entry('PA-OTHER-WH', { warehouse_id: 2n }),
      entry('PA-OTHER-LOT', { lot_id: 31n }),
      entry('PA-OTHER-SKU', { sku_id: 21n }),
      entry('PA-RELEASED', { location_id: 11n }),
      entry('PA-UNPICKED', { location_id: 12n }),
      entry('PA-FUTURE', { created_at: new Date('2026-10-09T00:00:00Z') }),
      entry('PA-NOT-CONFIRMED'),
    ];
    ledger.mockResolvedValue(entries);
    documents.mockResolvedValue(
      entries
        .filter((e) => e.reference_id !== 'PA-NOT-CONFIRMED')
        .map((e) => ({
          warehouse_id: e.warehouse_id,
          task_no: e.reference_id,
        })),
    );
    const result = await putawayCodesForPicking(db, [order(), order(2n, 2n)]);
    expect(result.get(101n)).toEqual(['PA-TOMATO-01', 'PA-TOMATO-02']);
    expect(result.get(102n)).toEqual(['PA-OTHER-WH']);
    expect(ledger).toHaveBeenCalledTimes(1);
    expect(ledger.mock.calls[0][0].where).toMatchObject({
      reference_type: { code: 'PUTAWAY' },
      movement_type: { code: 'PUTAWAY_IN' },
      qty_change: { gt: 0 },
      OR: [
        {
          warehouse_id: 1n,
          location_id: 10n,
          sku_id: 20n,
          lot_id: 30n,
          created_at: { lte: created },
        },
        {
          warehouse_id: 2n,
          location_id: 10n,
          sku_id: 20n,
          lot_id: 30n,
          created_at: { lte: created },
        },
      ],
    });
    expect(documents.mock.calls[0][0].where).toMatchObject({
      kind: 'PUTAWAY',
      status: 'CONFIRMED',
    });
  });
  it('keeps lotless stock separate and does not invent a code for stock without putaway', async () => {
    ledger.mockResolvedValue([
      entry('PA-NO-LOT', { lot_id: null }),
      entry('PA-LOT'),
    ]);
    documents.mockResolvedValue([
      { warehouse_id: 1n, task_no: 'PA-NO-LOT' },
      { warehouse_id: 1n, task_no: 'PA-LOT' },
    ]);
    expect(
      (await putawayCodesForPicking(db, [order(1n, 1n, null)])).get(101n),
    ).toEqual(['PA-NO-LOT']);
    ledger.mockResolvedValue([]);
    expect((await putawayCodesForPicking(db, [order()])).get(101n)).toEqual([]);
    expect(documents).toHaveBeenCalledTimes(1);
  });
  it('does not query provenance without a picking task or picking allocations', async () => {
    await putawayCodesForPicking(db, [
      { ...order(), pick_task: null },
      { ...order(), items: [] },
    ]);
    expect(ledger).not.toHaveBeenCalled();
  });
  it('requires a confirmed document in the same warehouse as the ledger entry', async () => {
    ledger.mockResolvedValue([entry('PA-REAL')]);
    documents.mockResolvedValue([{ warehouse_id: 2n, task_no: 'PA-REAL' }]);
    expect(await confirmedPutawayEntries(db, { warehouse_id: 1n })).toEqual([]);
  });
  it('searches the displayed PA code using the same source dimensions and authorized warehouse', async () => {
    ledger.mockResolvedValue([entry('PA-TOMATO-01')]);
    documents.mockResolvedValue([
      { warehouse_id: 1n, task_no: 'PA-TOMATO-01' },
    ]);
    const core = new OperationsCoreService(db, undefined!, undefined!);
    const service = new OutboundService(core);
    await service.listPickTasks(
      Object.assign(new OutboundListQueryDto(), {
        search: 'PA-TOMATO',
        warehouseId: 1,
      }),
    );
    expect(ledger.mock.calls[0][0].where).toMatchObject({
      warehouse_id: 1n,
      reference_id: { contains: 'PA-TOMATO', mode: 'insensitive' },
    });
    const where = prisma.pick_tasks.findMany.mock.calls[0][0].where;
    expect(where.order).toEqual({ warehouse_id: 1n });
    expect(where.OR[1]).toEqual({
      order: { warehouse_id: 1n },
      created_at: { gte: earlier },
      items: {
        some: {
          allocation: {
            status: { not: 'RELEASED' },
            inventory: { location_id: 10n, sku_id: 20n, lot_id: 30n },
          },
        },
      },
    });
    expect(prisma.pick_tasks.count.mock.calls[0][0].where).toEqual(where);
  });
  it('returns the same saved PA references on order detail, picking detail and picking list', async () => {
    const saved = order();
    Object.assign(saved.items[0], {
      requested_quantity: new Prisma.Decimal(10),
      base_quantity: new Prisma.Decimal(10),
      unit_price: new Prisma.Decimal(0),
    });
    saved.items[0].target_quantity = new Prisma.Decimal(10);
    for (const allocation of saved.items[0].allocations) {
      allocation.quantity = new Prisma.Decimal(10);
      allocation.picked_quantity = new Prisma.Decimal(0);
      allocation.packed_quantity = new Prisma.Decimal(0);
      allocation.shipped_quantity = new Prisma.Decimal(0);
    }
    prisma.outbound_orders.findFirst.mockResolvedValue(saved);
    prisma.pick_tasks.findFirst.mockResolvedValue({ order_id: saved.id });
    prisma.pick_tasks.findMany.mockResolvedValueOnce([
      { ...saved.pick_task, order: saved },
    ]);
    ledger.mockResolvedValue([entry('PA-TOMATO-01')]);
    documents.mockResolvedValue([
      { warehouse_id: 1n, task_no: 'PA-TOMATO-01' },
    ]);
    const service = new OutboundService(
      new OperationsCoreService(db, undefined!, undefined!),
    );
    const detail = await service.getOrder(1, 1);
    const picking = await service.getPickTask(101, 1);
    const list = await service.listPickTasks(
      Object.assign(new OutboundListQueryDto(), { warehouseId: 1 }),
    );
    expect(detail.pick_task?.putawayTaskNos).toEqual(['PA-TOMATO-01']);
    expect(picking.pick_task?.putawayTaskNos).toEqual(
      detail.pick_task?.putawayTaskNos,
    );
    expect(list.items[0].putawayTaskNos).toEqual(
      detail.pick_task?.putawayTaskNos,
    );
    expect(list.items[0].order.pick_task?.putawayTaskNos).toEqual(
      detail.pick_task?.putawayTaskNos,
    );
    expect(detail.pick_task?.id).toEqual(101n);
  });
});
