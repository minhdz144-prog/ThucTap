import { INVENTORY_STATUS } from '@/constants';
import type { InventoryBalance } from '@/features/inventory/types/inventory.types';

export type InventoryStockStatus =
  | typeof INVENTORY_STATUS.NORMAL
  | typeof INVENTORY_STATUS.LOW
  | typeof INVENTORY_STATUS.OUT_OF_STOCK;

export function getInventoryStockStatus(
  balance: Pick<InventoryBalance, 'qtyOnHand' | 'qtyAvailable'>
): InventoryStockStatus {
  const total = Number(balance.qtyOnHand);
  if (Number.isFinite(total) && total <= 0) return INVENTORY_STATUS.OUT_OF_STOCK;

  const available = Number(balance.qtyAvailable);
  return Number.isFinite(available) && available > 0
    ? INVENTORY_STATUS.NORMAL
    : INVENTORY_STATUS.LOW;
}
