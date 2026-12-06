'use client';
import { useRef, useState } from 'react';
import { PERMISSION, ACTION_OUTCOME, ROUTES } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useWarehouseCatalogs } from '@/hooks/use-warehouse-catalogs';
import { useDocumentAction } from '@/features/warehouse-workflows/hooks/use-document-action';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { destructionConfirmation, returnActionView } from '../utils/return-action-view';
import type { ReturnDestroyPayload } from '../types/return.types';
import { normalizeReturnDrafts } from '../utils/return-line-view';
import { returnService } from '../services/return.service';
import { parseReturnAction, returnActionPayload } from '../utils/return.utils';
import type { ReturnReceipt, ReturnAction, ReturnLineDraft } from '../types/return.types';
export function useReturnAction(
  receipt: ReturnReceipt,
  kind: ReturnAction,
  onSaved: () => void | Promise<void>
) {
  const { can, canAccess } = useWmsSession();
  const action = useDocumentAction(
    receipt.warehouseId,
    `return:${receipt.returnNo}:${kind}`,
    (value) => parseReturnAction(kind, value),
    onSaved
  );
  const catalogs = useWarehouseCatalogs(receipt.warehouseId, kind === 'qc');
  const [rawValues, setValues] = useState<Record<string, ReturnLineDraft>>({});
  const [reason, setReason] = useState(''),
    [note, setNote] = useState(''),
    [confirmed, setConfirmed] = useState(false);
  const values = normalizeReturnDrafts(
    rawValues,
    catalogs.locations.error ? undefined : (catalogs.locations.data ?? undefined),
    receipt.warehouseId,
    Boolean(action.pending)
  );
  const confirm = useConfirmDialog();
  const submitting = useRef(false);
  const view = returnActionView(receipt, kind, values);
  const locked = action.busy || Boolean(action.pending) || !view.eligible;
  async function submit() {
    if (submitting.current || action.busy) return;
    submitting.current = true;
    try {
      if (!confirmed && !action.pending)
        throw new Error('Xác nhận đã kiểm tra số lượng và thao tác.');
      const body =
        action.pending ??
        returnActionPayload(
          receipt,
          kind,
          values,
          catalogs.locations.data ?? [],
          `RET-${kind}-${crypto.randomUUID()}`,
          reason,
          note
        );
      if (
        kind === 'destroy' &&
        !action.pending &&
        !(await confirm(
          'Hủy hàng lỗi khỏi tồn kho?',
          destructionConfirmation(receipt, body as ReturnDestroyPayload)
        ))
      )
        return;
      const result = await action.submit(
        PERMISSION.OUTBOUND.RETURN,
        'Đã cập nhật phiếu trả.',
        () => body,
        (payload) => returnService.action(receipt.returnNo, kind, payload)
      );
      if (result === ACTION_OUTCOME.SAVED) {
        setValues({});
        setReason('');
        setNote('');
        setConfirmed(false);
      }
    } catch (error) {
      action.validationError(error);
    } finally {
      submitting.current = false;
    }
  }

  return {
    locationsHref:
      canAccess(ROUTES.LOCATIONS) &&
      (can(PERMISSION.LOCATION.CREATE) || can(PERMISSION.LOCATION.UPDATE))
        ? ROUTES.LOCATIONS
        : undefined,
    ...view,
    locked,
    changeLine: (id: string, value: ReturnLineDraft) =>
      setValues((old) => ({ ...old, [id]: value })),
    action,
    catalogs,
    values,
    setValues,
    reason,
    setReason,
    note,
    setNote,
    confirmed,
    setConfirmed,
    submit,
  };
}
