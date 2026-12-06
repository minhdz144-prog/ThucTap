import { compareDecimalText, decimalText, identifierText } from '@/lib/numeric-contract';
import type { InventoryDetail } from '@/features/inventory/types/inventory.types';

export function adjustmentPayload(inventory: InventoryDetail, counted: string, reason: string) {
  const quantity = decimalText(counted);
  if (
    compareDecimalText(quantity, '0') < 0 ||
    compareDecimalText(quantity, inventory.qtyReserved) < 0 ||
    compareDecimalText(quantity, inventory.qtyOnHand) === 0 ||
    !reason.trim()
  )
    throw new Error(
      'Nhập lượng thực đếm khác tồn hệ thống, không thấp hơn lượng giữ, và lý do điều chỉnh.'
    );
  return {
    warehouseId: identifierText(inventory.warehouseId),
    inventoryId: identifierText(inventory.id),
    countedQuantity: quantity,
    reason: reason.trim(),
  };
}
