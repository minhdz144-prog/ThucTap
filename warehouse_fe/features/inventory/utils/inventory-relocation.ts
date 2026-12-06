import { LOCATION_PURPOSE } from '@/constants';
import type { InventoryBalance } from '../types/inventory.types';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
export function relocationTarget(
  balance: InventoryBalance,
  locations: WarehouseLocation[],
  loadedLocations: WarehouseLocation[],
  workingWarehouse: { id: string | null }
) {
  const warehouseId = Number(balance.warehouseId);
  const expiry = balance.lot?.expiryDate?.slice(0, 10);
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const warningDay = new Date(`${today}T00:00:00Z`);
  warningDay.setUTCDate(warningDay.getUTCDate() + 7);
  const purpose =
    expiry && expiry < today
      ? LOCATION_PURPOSE.EXPIRED
      : expiry && expiry <= warningDay.toISOString().slice(0, 10)
        ? LOCATION_PURPOSE.NEAR_EXPIRY
        : undefined;
  const target = purpose
    ? (locations.length ? locations : loadedLocations).find(
        (location) =>
          location.warehouseId === warehouseId &&
          location.purpose === purpose &&
          location.isActive &&
          location.canPutaway !== false &&
          location.canStore !== false &&
          location.id !== Number(balance.locationId)
      )
    : undefined;
  const enabled =
    Number(workingWarehouse.id) === warehouseId &&
    !balance.isBlocked &&
    Number(balance.qtyAvailable) > 0;
  return { warehouseId, purpose, target, enabled };
}
