'use client';
import { useEffect } from 'react';
import { useAuthStore } from '@/stores/auth.store';
import { RESOURCE_REFRESH_INTERVAL, subscribeResourceWrites } from '@/lib/resource-refresh';

// Only reads are repeated. Hidden/offline tabs wait until visible/online again.
export function useResourceRefresh(enabled: boolean, refresh: () => Promise<unknown>) {
  const identity = useAuthStore((state) => state.user?.id);
  const warehouse = useAuthStore((state) => state.workingWarehouseKey);
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    let active = true;
    let pending = false;
    let queued = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const current = () =>
      active &&
      identity === useAuthStore.getState().user?.id &&
      warehouse === useAuthStore.getState().workingWarehouseKey;
    const visible = () => document.visibilityState !== 'hidden' && navigator.onLine !== false;
    const run = async () => {
      if (!current() || !visible()) return;
      if (pending) {
        queued = true;
        return;
      }
      pending = true;
      try {
        await refresh();
      } catch {
        /* The owning resource reports read errors. */
      } finally {
        pending = false;
        if (queued && current()) {
          queued = false;
          schedule();
        }
      }
    };
    const schedule = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        void run();
      }, 100);
    };
    const unsubscribe = subscribeResourceWrites((userId) => {
      if (userId === identity && current()) schedule();
    });
    window.addEventListener('focus', schedule);
    window.addEventListener('online', schedule);
    document.addEventListener('visibilitychange', schedule);
    const interval = setInterval(() => void run(), RESOURCE_REFRESH_INTERVAL);
    return () => {
      active = false;
      unsubscribe();
      clearInterval(interval);
      if (timer !== undefined) clearTimeout(timer);
      window.removeEventListener('focus', schedule);
      window.removeEventListener('online', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [enabled, refresh, identity, warehouse]);
}
