import { RETURN_DISPOSITION } from '@/constants';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import { scaledQuantity } from '@/features/warehouse-workflows/utils/quantity';
import type { ReturnLineDraft } from '../types/return.types';
import { returnLocations } from './return.utils';
import { RETURN_DESTINATION_LABELS, RETURN_DISPOSITIONS } from '../return.constants';

export function hasReturnQuantity(value: string) {
  try {
    return scaledQuantity(value) > BigInt(0);
  } catch {
    return false;
  }
}

export function normalizeReturnLine(
  value: ReturnLineDraft,
  locations: WarehouseLocation[],
  warehouseId: number
): ReturnLineDraft {
  const options = returnLocations(locations, warehouseId, value.disposition);
  const valid = options.some((location) => String(location.id) === value.locationId);
  const locationId = valid
    ? value.locationId
    : hasReturnQuantity(value.quantity) && options.length === 1
      ? String(options[0].id)
      : '';
  return locationId === value.locationId ? value : { ...value, locationId };
}

export function normalizeReturnDrafts(
  values: Record<string, ReturnLineDraft>,
  locations: WarehouseLocation[] | undefined,
  warehouseId: number,
  frozen = false
) {
  if (!locations || frozen) return values;
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      normalizeReturnLine(value, locations, warehouseId),
    ])
  );
}

export function returnLineView(
  value: ReturnLineDraft,
  max: string,
  locations: WarehouseLocation[],
  warehouseId: number,
  loading: boolean,
  catalogError: string | undefined,
  qc: boolean,
  destruction: boolean
) {
  const destinations = returnLocations(locations, warehouseId, value.disposition);
  const destinationLabel = RETURN_DESTINATION_LABELS[value.disposition];
  const required = !destruction && hasReturnQuantity(value.quantity);
  let error: string | undefined;
  if (value.quantity.trim()) {
    try {
      const quantity = scaledQuantity(value.quantity);
      if (quantity <= BigInt(0)) error = 'Số lượng phải lớn hơn 0.';
      else if (quantity > scaledQuantity(max)) error = 'Số lượng vượt lượng còn được xử lý.';
      else if (
        required &&
        !loading &&
        !catalogError &&
        !destinations.some((l) => String(l.id) === value.locationId)
      )
        error = `Chọn ô ${destinationLabel.toLowerCase()} cho dòng này.`;
    } catch {
      error = 'Số lượng phải là số dương, tối đa 4 chữ số thập phân.';
    }
  }
  return {
    destinations,
    destinationLabel,
    required,
    error,
    unavailable: loading || Boolean(catalogError) || !destinations.length,
    empty: !destruction && !loading && !catalogError && !destinations.length,
    disabled: Number(max) <= 0,
    classifications: Object.entries(RETURN_DISPOSITIONS).filter(
      ([key]) => !qc || key !== RETURN_DISPOSITION.QC_PENDING
    ),
    placeholder: loading
      ? 'Đang tải ô kệ…'
      : catalogError
        ? 'Chưa tải được ô kệ'
        : destinations.length
          ? `Chọn ô ${destinationLabel.toLowerCase()}`
          : `Chưa có ô ${destinationLabel.toLowerCase()}`,
  };
}
