'use client';

import { useCallback, useEffect, useRef } from 'react';
import { showConfirmDialog, type ConfirmDialogOptions } from '@/stores/confirm-dialog.store';
import { useAuthStore } from '@/stores/auth.store';

/** A pending decision belongs to the current screen, account and warehouse. */
export function useConfirmDialog() {
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  return useCallback(async (message: string, options?: Omit<ConfirmDialogOptions, 'signal'>) => {
    if (pending.current) return false;
    const context = useAuthStore.getState();
    const current = () => {
      const state = useAuthStore.getState();
      return (
        state.user === context.user && state.workingWarehouseKey === context.workingWarehouseKey
      );
    };
    const controller = new AbortController();
    pending.current = controller;
    const unsubscribe = useAuthStore.subscribe(() => {
      if (!current()) controller.abort();
    });
    try {
      return (
        (await showConfirmDialog(message, { ...options, signal: controller.signal })) &&
        !controller.signal.aborted &&
        current()
      );
    } finally {
      unsubscribe();
      if (pending.current === controller) pending.current = null;
    }
  }, []);
}
