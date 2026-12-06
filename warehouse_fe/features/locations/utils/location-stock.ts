import type { WarehouseLocation } from '../types/warehouse-location.types';
import type { LocationStockSummary } from '../services/location-stock.service';
export type BinState = 'unknown' | 'blocked' | 'stocked' | 'empty';
export const BIN_STATE_LABELS: Record<BinState, string> = {
  unknown: 'Chưa có dữ liệu tồn',
  blocked: 'Hạn chế soạn hàng',
  stocked: 'Có hàng',
  empty: 'Trống',
};
export const BIN_STATE_CLASSES: Record<BinState, string> = {
  unknown: 'border-border bg-muted/20 text-muted-foreground',
  blocked: 'border-amber-200 bg-amber-50 text-amber-900',
  stocked: 'border-primary/30 bg-primary/10 text-primary',
  empty: 'border-dashed border-border bg-white text-muted-foreground',
};
export function binState(
  location: WarehouseLocation,
  summary: LocationStockSummary[] | undefined
): BinState {
  if (!location.isActive || !location.isPickable) return 'blocked';
  if (summary === undefined) return 'unknown';
  const stock = summary.find((row) => row.locationId === String(location.id));
  if (stock?.blockedBalances || stock?.frozen) return 'blocked';
  return stock?.balances ? 'stocked' : 'empty';
}
