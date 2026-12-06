import { COUNT_STATUS, ADJUSTMENT_STATUS, LOCATION_TYPE } from '@/constants';
import { quantityNumber } from '@/features/warehouse-workflows/utils/quantity';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import type { CycleCount, SubmitCountPayload } from '../types/cycle-count.types';
export function countLocations(locations: WarehouseLocation[], warehouseId: number | undefined) {
  return locations.filter(
    (l) =>
      (warehouseId === undefined || l.warehouseId === warehouseId) &&
      l.isActive &&
      (l.locationType === LOCATION_TYPE.ZONE || l.locationType === LOCATION_TYPE.BIN)
  );
}
export function countPayload(
  count: CycleCount,
  values: Record<string, string>
): SubmitCountPayload {
  if (count.status !== COUNT_STATUS.IN_PROGRESS)
    throw new Error('Đợt kiểm kê không còn ở trạng thái đang thực hiện.');
  return {
    warehouseId: count.warehouseId,
    items: count.items.map((item) => {
      const value =
        values[item.id] ?? (item.countedQuantity !== null ? String(item.countedQuantity) : '');
      if (!value.trim())
        throw new Error(
          `Nhập số lượng thực đếm cho ${item.skuCode} / ${item.lotNo ?? 'không lô'} tại ${item.locationCode}, kể cả bằng 0.`
        );
      return { itemId: item.id, countedQuantity: quantityNumber(value, true) };
    }),
  };
}
export function canReviewCount(count: CycleCount, userId: string) {
  return (
    count.status === COUNT_STATUS.PENDING_APPROVAL &&
    count.adjustment?.status === ADJUSTMENT_STATUS.PENDING &&
    String(count.createdBy) !== String(userId) &&
    String(count.adjustment?.createdBy) !== String(userId)
  );
}
