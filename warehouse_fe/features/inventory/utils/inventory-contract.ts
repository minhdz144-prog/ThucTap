import { identifierText, decimalText } from '@/lib/numeric-contract';
import type { InventoryBalance, InventoryDetail } from '../types/inventory.types';
export function inventoryBalanceContract(row: InventoryBalance): InventoryBalance {
  return {
    ...row,
    id: identifierText(row.id),
    warehouseId: identifierText(row.warehouseId),
    skuId: identifierText(row.skuId),
    locationId: identifierText(row.locationId),
    lotId: row.lotId == null ? null : identifierText(row.lotId),
    qtyOnHand: decimalText(row.qtyOnHand),
    qtyReserved: decimalText(row.qtyReserved),
    qtyAvailable: decimalText(row.qtyAvailable),
    lot: row.lot ? { ...row.lot, id: identifierText(row.lot.id) } : null,
    sku: row.sku ? { ...row.sku, id: identifierText(row.sku.id) } : undefined,
    location: row.location ? { ...row.location, id: identifierText(row.location.id) } : undefined,
  };
}
export function inventoryDetailContract(row: InventoryDetail): InventoryDetail {
  return {
    ...inventoryBalanceContract(row),
    reservations: row.reservations.map((reservation) => ({
      ...reservation,
      id: identifierText(reservation.id),
      quantity: decimalText(reservation.quantity),
    })),
  };
}
