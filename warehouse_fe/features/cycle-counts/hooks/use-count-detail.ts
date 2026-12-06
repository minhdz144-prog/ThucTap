'use client';
import { PERMISSION } from '@/constants';
import { useCallback } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { cycleCountService } from '../services/cycle-count.service';
export function useCountDetail({ warehouseId, id }: { warehouseId: number; id: string }) {
  const { user, can } = useWmsSession();
  const fetcher = useCallback(
    () => cycleCountService.detail(id, String(warehouseId)),
    [id, warehouseId]
  );
  const r = useScopedResource(
    `${user.id}:${warehouseId}:${id}`,
    can(PERMISSION.STOCK.READ),
    fetcher
  );
  return { r };
}
