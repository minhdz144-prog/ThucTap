import { ConflictException } from '@nestjs/common';
import { REFERENCE_TYPE, STATUS } from '../../../common/constant';
import { Tx } from './operations-core.service';

/** Persistent approvals/unfinished picks claim the whole source BIN, across SKUs and lots.
 * Call write checks only inside core.write, whose warehouse lock serializes approvals/picks.
 */
export async function pickingLocationConflicts(tx: Tx, orderId: bigint) {
  return tx.$queryRaw<
    Array<{
      locationId: bigint;
      locationPath: string;
      orderNo: string;
      employeeName: string;
    }>
  >`
    SELECT DISTINCT loc.id AS "locationId", COALESCE(loc.full_path, loc.code) AS "locationPath",
      other_order.order_no AS "orderNo",
      COALESCE(u.full_name, u.username, 'Nhân viên') AS "employeeName"
    FROM outbound_allocations own
    JOIN outbound_order_lines own_line ON own_line.id = own.line_id
    JOIN inventory own_inventory ON own_inventory.id = own.inventory_id
    JOIN locations loc ON loc.id = own_inventory.location_id
    JOIN inventory other_inventory ON other_inventory.location_id = loc.id
    JOIN outbound_allocations other ON other.inventory_id = other_inventory.id
    JOIN outbound_order_lines other_line ON other_line.id = other.line_id
    JOIN outbound_orders other_order ON other_order.id = other_line.order_id
    LEFT JOIN operation_assignments assignment ON assignment.document_type = ${REFERENCE_TYPE.OUTBOUND}
      AND assignment.document_id = other_order.id
    LEFT JOIN pick_tasks task ON task.order_id = other_order.id
    LEFT JOIN users u ON u.id = COALESCE(assignment.assigned_to, task.assigned_to)
    WHERE own_line.order_id = ${orderId} AND other_order.id <> ${orderId}
      AND own.status = ${STATUS.RESERVED} AND own.quantity > own.picked_quantity
      AND other.status = ${STATUS.RESERVED} AND other.quantity > other.picked_quantity
      AND other_order.status IN (${STATUS.RESERVED}, ${STATUS.PICKING})
      AND (assignment.status = ${STATUS.APPROVED} OR task.status = ${STATUS.IN_PROGRESS})
    ORDER BY "locationPath", "orderNo"
  `;
}

export async function assertPickingLocationsAvailable(tx: Tx, orderId: bigint) {
  const [conflict] = await pickingLocationConflicts(tx, orderId);
  if (conflict)
    throw new ConflictException(
      `Ô ${conflict.locationPath} đang dành cho ${conflict.employeeName} lấy hàng theo đơn ${conflict.orderNo}. Chờ lấy xong hoặc hủy lệnh trước khi duyệt/lấy hàng tại ô này.`,
    );
}

export async function assertPickingReadyForApproval(tx: Tx, orderId: bigint) {
  const order = await tx.outbound_orders.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      items: { include: { allocations: { include: { reservation: true } } } },
    },
  });
  if (
    (order.status !== STATUS.RESERVED && order.status !== STATUS.PICKING) ||
    !order.items.some((line) => line.target_quantity.greaterThan(0)) ||
    order.items.some((line) => {
      const allocations = line.allocations.filter(
        (a) => a.status !== STATUS.RELEASED,
      );
      const total = allocations.reduce(
        (sum, a) => sum.plus(a.quantity),
        line.target_quantity.mul(0),
      );
      return (
        !total.equals(line.target_quantity) ||
        allocations.some(
          (a) =>
            a.quantity.greaterThan(a.picked_quantity) &&
            (a.status !== STATUS.RESERVED ||
              a.reservation?.status !== STATUS.ACTIVE ||
              !a.reservation.quantity.equals(
                a.quantity.minus(a.picked_quantity),
              )),
        )
      );
    })
  )
    throw new ConflictException(
      'Cần phân bổ và giữ đủ hàng trước khi duyệt quyền lấy hàng.',
    );
  await assertPickingLocationsAvailable(tx, orderId);
}
