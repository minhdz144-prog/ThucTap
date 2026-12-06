import { BadRequestException } from '@nestjs/common';
import type { Order } from './outbound-order';
import { minimumShelfLifeDays } from '../operations/lot-policy';
export function pickingDeadline(
  deliveryDate: string | undefined,
  due: string | null | undefined,
  now = new Date(),
) {
  if (!due) return null;
  if (!/T.*(Z|[+-]\d{2}:\d{2})$/.test(due))
    throw new BadRequestException('Hạn soạn cần thời điểm có múi giờ.');
  const deadline = new Date(due),
    delivery = deliveryDate ? new Date(deliveryDate) : null;
  if (
    !delivery ||
    !Number.isFinite(delivery.getTime()) ||
    !Number.isFinite(deadline.getTime()) ||
    deadline <= now ||
    deadline > delivery
  )
    throw new BadRequestException(
      'Hạn soạn phải ở tương lai và không sau thời điểm giao hàng.',
    );
  return deadline;
}
export function allocationShelfLife(order: Order, lineId: bigint | undefined) {
  return (
    order.items.find((line) => line.id === lineId)?.minimum_shelf_life_days ??
    order.minimum_shelf_life_days ??
    minimumShelfLifeDays()
  );
}
