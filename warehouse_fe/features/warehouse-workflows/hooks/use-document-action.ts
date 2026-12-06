'use client';
import { useRef, useState } from 'react';
import { ACTION_OUTCOME, type PermissionCode } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { isOutboundContextCurrent, useOutboundAction } from '@/hooks/use-warehouse-action';

export function readPendingDocument<T>(key: string, parse: (value: unknown) => T): T | undefined {
  try {
    const raw = typeof window === 'undefined' ? null : window.sessionStorage?.getItem(key);
    return raw ? parse(JSON.parse(raw)) : undefined;
  } catch {
    return undefined;
  }
}
function save(key: string, value?: unknown) {
  try {
    if (value === undefined) window.sessionStorage?.removeItem(key);
    else window.sessionStorage?.setItem(key, JSON.stringify(value));
  } catch {
    /* The in-memory copy remains available if browser storage is unavailable. */
  }
}
export function useDocumentAction<T extends { warehouseId: number | string }>(
  warehouseId: number,
  name: string,
  parse: (value: unknown) => T,
  onSaved: () => void | Promise<void>
) {
  const { user, can } = useWmsSession();
  const key = `wms:pending:${user.id}:${warehouseId}:${name}`;
  const [pending, setPending] = useState<T | undefined>(() =>
    readPendingDocument(key, (value) => {
      const body = parse(value);
      if (String(body.warehouseId) !== String(warehouseId)) throw new Error('Kho không khớp.');
      return body;
    })
  );
  const submitted = useRef<T | undefined>(pending);
  const submitting = useRef(false);
  const action = useOutboundAction(warehouseId, onSaved);
  async function submit(
    permission: PermissionCode,
    label: string,
    payload: () => T,
    send: (body: T) => Promise<unknown>
  ) {
    if (submitting.current || !can(permission) || !isOutboundContextCurrent(user.id, warehouseId))
      return ACTION_OUTCOME.BLOCKED;
    submitting.current = true;
    try {
      const body = submitted.current ?? payload();
      submitted.current = body;
      setPending(body);
      save(key, body);
      const result = await action.run(permission, label, () => send(body), true);
      if (result === ACTION_OUTCOME.SAVED || result === ACTION_OUTCOME.REJECTED) {
        submitted.current = undefined;
        setPending(undefined);
        save(key);
      }
      return result;
    } catch (error) {
      action.validationError(error);
      return ACTION_OUTCOME.REJECTED;
    } finally {
      submitting.current = false;
    }
  }
  return { ...action, pending, submit };
}
