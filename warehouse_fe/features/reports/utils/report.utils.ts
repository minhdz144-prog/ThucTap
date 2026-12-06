import { LOCALE, ROUTES } from '@/constants';

import type { InventoryReportRow, LedgerInitialFilter, LedgerEntry } from '../types/report.types';

export const reportQuantity = (n: number | undefined) =>
  n === undefined ? '—' : n.toLocaleString(LOCALE.VI, { maximumFractionDigits: 4 });
export function ledgerLink(row: InventoryReportRow) {
  const q = new URLSearchParams({
    warehouseId: String(row.warehouseId),
    skuId: String(row.sku.id),
    locationId: String(row.location.id),
  });
  if (row.lot) {
    q.set('lotId', String(row.lot.id));
    q.set('lotNo', row.lot.lotNo);
  }
  return `${ROUTES.LEDGER}?${q}`;
}
export function parseLedgerFilter(
  params: Record<string, string | string[] | undefined>
): LedgerInitialFilter {
  const id = (key: string) =>
    typeof params[key] === 'string' &&
    /^[1-9]\d*$/.test(params[key]) &&
    Number.isSafeInteger(Number(params[key]))
      ? Number(params[key])
      : undefined;
  return {
    warehouseId: id('warehouseId'),
    skuId: id('skuId'),
    locationId: id('locationId'),
    lotId: id('lotId'),
    lotNo: typeof params.lotNo === 'string' ? params.lotNo.slice(0, 100) : undefined,
  };
}
export function ledgerDateRange(from: string, to: string) {
  if (from && to && from > to) throw new Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  return {
    fromDate: from ? `${from}T00:00:00.000+07:00` : undefined,
    toDate: to ? `${to}T23:59:59.999+07:00` : undefined,
  };
}

// Return receipts expose human-readable notes through their own typed API.
export function ledgerNote(entry: LedgerEntry) {
  return entry.movementType.code.startsWith('RETURN_')
    ? 'Xem biên bản trong mục Trả hàng & QC.'
    : (entry.note ?? '—');
}
