import { RECEIPT_STATUS_LABELS } from '@/constants';

import type { ConfirmReceiptPayload, Receipt } from '@/features/inbound/types/inbound.types';

export const receiptStatusLabel = (status: Receipt['status']) => RECEIPT_STATUS_LABELS[status];

export function receiptConfirmationPayload(receipt: Receipt): ConfirmReceiptPayload {
  return {
    receiptId: receipt.id,
    warehouseId: receipt.warehouse.id,
    receivedItems: receipt.items.map((item) => ({
      lineId: item.id,
      skuId: item.skuId,
      uomId: item.uomId,
      receivedQuantity: item.expectedQuantity,
      ...(item.lotNo ? { lotNo: item.lotNo } : {}),
      ...(item.manufacturedAt ? { manufacturedAt: item.manufacturedAt.slice(0, 10) } : {}),
      ...(item.expiryDate ? { expiryDate: item.expiryDate.slice(0, 10) } : {}),
    })),
  };
}
