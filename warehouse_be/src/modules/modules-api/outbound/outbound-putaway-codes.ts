import { Prisma } from '@prisma/client';
import { REFERENCE_TYPE, SORT_ORDER, STATUS } from '../../../common/constant';
import { PrismaService } from '../../modules-system/prisma/prisma.service';

export type PickingOrder = Prisma.outbound_ordersGetPayload<{
  include: typeof import('../../../common/constant').OUTBOUND_ORDER_INCLUDE;
}>;

/** Only persisted, confirmed putaway receipts into the allocated source bin. */
export async function confirmedPutawayEntries(
  prisma: PrismaService,
  where: Prisma.stock_ledgerWhereInput,
) {
  const entries = await prisma.stock_ledger.findMany({
    where: {
      ...where,
      reference_type: { code: REFERENCE_TYPE.PUTAWAY },
      movement_type: { code: `${REFERENCE_TYPE.PUTAWAY}_IN` },
      qty_change: { gt: 0 },
    },
    select: {
      warehouse_id: true,
      location_id: true,
      sku_id: true,
      lot_id: true,
      reference_id: true,
      created_at: true,
    },
    orderBy: [{ created_at: SORT_ORDER.ASC }, { id: SORT_ORDER.ASC }],
  });
  if (!entries.length) return [];
  const documents = await prisma.movement_tasks.findMany({
    where: {
      kind: REFERENCE_TYPE.PUTAWAY,
      status: STATUS.CONFIRMED,
      OR: entries.map((entry) => ({
        warehouse_id: entry.warehouse_id,
        task_no: entry.reference_id,
      })),
    },
    select: { warehouse_id: true, task_no: true },
  });
  const confirmed = new Set(
    documents.map((document) => `${document.warehouse_id}:${document.task_no}`),
  );
  return entries.filter((entry) =>
    confirmed.has(`${entry.warehouse_id}:${entry.reference_id}`),
  );
}

function pickingSources(order: PickingOrder) {
  const ids = new Set(order.pick_task?.items.map((item) => item.allocation_id));
  return order.items.flatMap((line) =>
    line.allocations
      .filter(
        (allocation) =>
          ids.has(allocation.id) && allocation.status !== STATUS.RELEASED,
      )
      .map((allocation) => allocation.inventory),
  );
}

export async function putawayCodesForPicking(
  prisma: PrismaService,
  orders: PickingOrder[],
) {
  const sources = orders.flatMap((order) =>
    order.pick_task
      ? pickingSources(order).map((inventory) => ({
          warehouse_id: order.warehouse_id,
          location_id: inventory.location_id,
          sku_id: inventory.sku_id,
          lot_id: inventory.lot_id,
          created_at: { lte: order.pick_task!.created_at },
        }))
      : [],
  );
  const codes = new Map<bigint, string[]>();
  if (!sources.length) return codes;
  const entries = await confirmedPutawayEntries(prisma, { OR: sources });
  for (const order of orders) {
    const task = order.pick_task;
    if (!task) continue;
    const inventory = pickingSources(order);
    codes.set(task.id, [
      ...new Set(
        entries
          .filter(
            (entry) =>
              entry.warehouse_id === order.warehouse_id &&
              entry.created_at <= task.created_at &&
              inventory.some(
                (source) =>
                  source.location_id === entry.location_id &&
                  source.sku_id === entry.sku_id &&
                  source.lot_id === entry.lot_id,
              ),
          )
          .map((entry) => entry.reference_id),
      ),
    ]);
  }
  return codes;
}
