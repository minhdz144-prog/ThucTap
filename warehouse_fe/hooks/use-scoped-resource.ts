'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useResourceRefresh } from './use-resource-refresh';
import { useAuthStore } from '@/stores/auth.store';
import { getWmsErrorMessage } from '@/lib/api-error';

// Results belong to the identity, warehouse and query that requested them.
export function useScopedResource<T>(key: string, enabled: boolean, fetcher: () => Promise<T>) {
  const sequence = useRef(0);
  const [state, setState] = useState<{
    key: string;
    data?: T;
    error?: string;
    loading: boolean;
  }>({
    key: '',
    loading: false,
  });
  const reload = useCallback(
    async (background = false) => {
      const request = ++sequence.current;
      if (!enabled) return;
      const identity = useAuthStore.getState().user?.id;
      const warehouse = useAuthStore.getState().workingWarehouseKey;
      const current = () =>
        request === sequence.current &&
        identity === useAuthStore.getState().user?.id &&
        warehouse === useAuthStore.getState().workingWarehouseKey;
      setState((previous) => ({
        key,
        data: background && previous.key === key ? previous.data : undefined,
        loading: !background,
      }));
      try {
        const data = await fetcher();
        if (current()) setState({ key, data, loading: false });
      } catch (error) {
        if (current())
          setState((previous) => ({
            key,
            data: background && previous.key === key ? previous.data : undefined,
            error: getWmsErrorMessage(error),
            loading: false,
          }));
      }
    },
    [key, enabled, fetcher]
  );
  const invalidate = useCallback(() => {
    sequence.current++;
  }, []);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return reload();
    });
    return () => {
      active = false;
      invalidate();
    };
  }, [reload, invalidate]);
  const refresh = useCallback(() => reload(true), [reload]);
  useResourceRefresh(enabled, refresh);
  const current = enabled && state.key === key;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: enabled && (!current || state.loading),
    refresh,
    reload: useCallback(() => reload(), [reload]),
  };
}
