'use client';

import { type ReceiptAction, RECEIPT_ACTION, RECEIPT_STATUS, PERMISSION } from '@/constants';

import { useRef, useState } from 'react';
import { showToastMessage } from '@/lib/toast-message';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { useWmsSession } from '@/features/auth/context/session-context';
import { inboundService } from '@/features/inbound/services/inbound.service';
import type { Receipt } from '@/features/inbound/types/inbound.types';
import { receiptConfirmationPayload } from '@/features/inbound/utils/receipt-actions';
import { getWmsErrorMessage } from '@/lib/api-error';

export function useReceiptActions(onUpdated: () => Promise<void>) {
  const { can, workingWarehouse } = useWmsSession();
  const pending = useRef(false);
  const confirm = useConfirmDialog();
  const [action, setAction] = useState<{
    id: number;
    kind: ReceiptAction;
  } | null>(null);

  async function act(receipt: Receipt, kind: ReceiptAction) {
    if (
      pending.current ||
      receipt.status !== RECEIPT_STATUS.DRAFT ||
      String(receipt.warehouse.id) !== workingWarehouse.id ||
      !can(kind === RECEIPT_ACTION.CONFIRM ? PERMISSION.INBOUND.RECEIVE : PERMISSION.INBOUND.CREATE)
    )
      return;
    const message =
      kind === RECEIPT_ACTION.CONFIRM
        ? `Xác nhận nhập kho phiếu ${receipt.receiptNo}?`
        : `Hủy phiếu nhập nháp ${receipt.receiptNo}?`;
    pending.current = true;
    try {
      if (
        !(await confirm(message, {
          id: `receipt:${receipt.id}:${kind}`,
          description:
            kind === RECEIPT_ACTION.CONFIRM
              ? `Toàn bộ ${receipt.items.length} dòng sẽ được nhận theo số lượng dự kiến và ghi vào tồn kho.`
              : 'Phiếu sẽ được giữ trong lịch sử.',
          confirmLabel: kind === RECEIPT_ACTION.CONFIRM ? 'Xác nhận' : 'Hủy phiếu',
          cancelLabel: 'Quay lại',
          destructive: kind === RECEIPT_ACTION.CANCEL,
        }))
      )
        return;
      setAction({ id: receipt.id, kind });
      if (kind === RECEIPT_ACTION.CONFIRM)
        await inboundService.confirmReceipt(receiptConfirmationPayload(receipt));
      else
        await inboundService.cancelReceipt({
          receiptId: receipt.id,
          warehouseId: receipt.warehouse.id,
        });
      showToastMessage(
        'success',
        kind === RECEIPT_ACTION.CONFIRM
          ? `Đã xác nhận nhập kho phiếu ${receipt.receiptNo}.`
          : `Đã hủy phiếu ${receipt.receiptNo}.`
      );
      await onUpdated();
    } catch (error) {
      showToastMessage('error', getWmsErrorMessage(error));
    } finally {
      pending.current = false;
      setAction(null);
    }
  }

  return {
    action,
    confirmReceipt: (receipt: Receipt) => act(receipt, RECEIPT_ACTION.CONFIRM),
    cancelReceipt: (receipt: Receipt) => act(receipt, RECEIPT_ACTION.CANCEL),
  };
}
