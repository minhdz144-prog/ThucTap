import { RETURN_DISPOSITION, RETURN_MOVEMENT, RETURN_STATUS } from '@/constants';
import { quantityString, scaledQuantity } from '@/features/warehouse-workflows/utils/quantity';
import type {
  ReturnAction,
  ReturnDestroyPayload,
  ReturnLineDraft,
  ReturnReceipt,
} from '../types/return.types';
import { canReverseReturn, damagedSources, pendingQcQuantity } from './return.utils';

export function returnActionView(
  receipt: ReturnReceipt,
  kind: ReturnAction,
  values: Record<string, ReturnLineDraft>
) {
  const sources = damagedSources(receipt);
  const qcSummaries = receipt.items
    .filter((item) => item.disposition === RETURN_DISPOSITION.QC_PENDING)
    .map((item) => {
      const amount = (disposition: string) =>
        quantityString(
          receipt.inspectionEvents
            .filter(
              (event) =>
                event.movementType === RETURN_MOVEMENT.QC_IN &&
                event.metadata?.receiptEntryId === item.receiptEntryId &&
                event.metadata?.disposition === disposition
            )
            .reduce((sum, event) => sum + scaledQuantity(event.quantity), BigInt(0))
        );
      return {
        ...item,
        remaining: pendingQcQuantity(receipt, item.receiptEntryId),
        restocked: amount(RETURN_DISPOSITION.RESTOCK),
        damaged: amount(RETURN_DISPOSITION.DAMAGED),
        entering: values[item.receiptEntryId]?.quantity || '0',
      };
    });
  const qcRows = qcSummaries.filter((item) => scaledQuantity(item.remaining) > BigInt(0));
  return {
    qcSummaries,
    sources,
    qcRows,
    eligible:
      !receipt.legacyUnlinked &&
      receipt.status !== RETURN_STATUS.REVERSED &&
      (kind === 'reverse'
        ? canReverseReturn(receipt)
        : kind === 'destroy'
          ? sources.length > 0
          : qcRows.length > 0),
  };
}

export function destructionConfirmation(receipt: ReturnReceipt, payload: ReturnDestroyPayload) {
  const sources = damagedSources(receipt);
  const total = quantityString(
    payload.items.reduce((sum, item) => sum + scaledQuantity(String(item.quantity)), BigInt(0))
  );
  return {
    description:
      payload.items
        .map((item) => {
          const source = sources.find((s) => s.id === item.stockEntryId);
          return `${source?.skuCode ?? 'Hàng lỗi'} · Lô ${source?.lotNo ?? 'không lô'} · Ô ${source?.locationId ?? '—'}: ${item.quantity} đơn vị cơ sở`;
        })
        .join('\n') + `\nLý do: ${payload.reason}\nThao tác sẽ trừ tồn vật lý.`,
    confirmLabel:
      payload.items.length === 1
        ? `Xác nhận hủy ${total} đơn vị cơ sở`
        : `Xác nhận hủy ${payload.items.length} dòng hàng`,
    destructive: true,
  };
}
