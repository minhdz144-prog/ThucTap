import { PERMISSION, ORDER_STATUS_GROUPS, type PermissionCode } from '@/constants';
import type { OutboundOrder } from '../types/outbound.types';

export function catchWeightView(
  order: OutboundOrder,
  can: (permission: PermissionCode) => boolean
) {
  const lines = order.items.filter((line) => line.sku.isCatchWeight);
  const pending = lines.filter(
    (line) => Number(line.targetQuantity) > 0 && line.actualQuantity == null
  );
  const allowed = can(PERMISSION.OUTBOUND.PICK) && can(PERMISSION.UOM.READ);
  return {
    lines,
    pending,
    missing: ORDER_STATUS_GROUPS.PACKABLE.includes(order.status) && pending.length > 0,
    allowed,
    message: allowed
      ? `Còn ${pending.length} dòng cần xác nhận cân thực tế trước khi đóng gói.`
      : 'Cần người có quyền soạn hàng và xem đơn vị cân ghi nhận cân thực tế trước khi đóng gói.',
  };
}
