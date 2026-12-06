'use client';

import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import { type PermissionCode, HTTP_STATUS, ACTION_OUTCOME, type ActionOutcome } from '@/constants';

import { useRef, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useAuthStore } from '@/stores/auth.store';
import { getRequestWarehouseId } from '@/lib/api-warehouse';
import { getWmsErrorMessage } from '@/lib/api-error';
import { isAxiosError } from 'axios';
export type { ActionOutcome } from '@/constants';
export function isOutboundContextCurrent(
  userId: string,
  warehouseId: number | string,
  contextWarehouseId: string | null = String(warehouseId)
) {
  const state = useAuthStore.getState();
  return (
    state.user?.id === userId &&
    getRequestWarehouseId({}, state) === contextWarehouseId &&
    (contextWarehouseId === null || contextWarehouseId === String(warehouseId))
  );
}
export function useOutboundAction(
  warehouseId: number | string,
  onSaved: () => void | Promise<void>
) {
  const { user, can, workingWarehouse } = useWmsSession();
  const isCurrent = () => isOutboundContextCurrent(user.id, warehouseId, workingWarehouse.id);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useToastError(undefined);
  const [success, setSuccess] = useState<string>();
  async function run(
    permission: PermissionCode,
    label: string,
    action: () => Promise<unknown>,
    retryable = false
  ): Promise<ActionOutcome> {
    if (pending.current || !can(permission) || !isCurrent()) return ACTION_OUTCOME.BLOCKED;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    setSuccess(undefined);
    try {
      await action();
      if (isCurrent()) {
        setSuccess(label);
        showToastMessage('success', label);
        await onSaved();
      }
      return ACTION_OUTCOME.SAVED;
    } catch (caught) {
      const rejected =
        isAxiosError(caught) &&
        Boolean(caught.response && caught.response.status < HTTP_STATUS.INTERNAL_SERVER_ERROR);
      if (isCurrent())
        setError(
          getWmsErrorMessage(caught) +
            (rejected ? '' : ' Kiểm tra lại đơn trước khi gửi tiếp; kết quả có thể đã được lưu.')
        );
      if (!rejected && !retryable && isCurrent()) await onSaved();
      return rejected ? ACTION_OUTCOME.REJECTED : ACTION_OUTCOME.UNKNOWN;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function validationError(caught: unknown) {
    const message = getWmsErrorMessage(caught);
    setError(message);
  }
  return { busy, error, success, run, validationError };
}
