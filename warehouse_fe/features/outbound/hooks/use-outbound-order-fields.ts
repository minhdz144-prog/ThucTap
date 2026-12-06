import { outboundScheduleBounds } from '../utils/outbound-schedule';
import type { Sku } from '@/features/master-data/types/master-data.types';
import { baseSkuUnit } from '@/features/master-data/utils/sku-units';
import type { OutboundDraftLine } from '../types/outbound-draft.types';

export function useOutboundOrderFields(
  skus: Sku[],
  lines: OutboundDraftLine[],
  onUpdateLine: (key: number, patch: Partial<OutboundDraftLine>) => void,
  deliveryDate = '',
  pickingDueAt = ''
) {
  const rows = lines.map((line) => ({
    line,
    sku: skus.find((sku) => String(sku.id) === line.skuId),
  }));
  return {
    rows,
    scheduleBounds: outboundScheduleBounds(deliveryDate, pickingDueAt),
    skuOptions: skus.map((sku) => ({
      value: String(sku.id),
      label: `${sku.skuCode} · ${sku.name}`,
    })),
    needsDeliveryDate: rows.some(({ sku }) => sku?.isExpiryTracked),
    changeSku: (line: OutboundDraftLine, skuId: string) =>
      onUpdateLine(line.key, {
        skuId,
        uomId: baseSkuUnit(skus.find((sku) => String(sku.id) === skuId))?.uomId,
        uomLabel: undefined,
      }),
  };
}
