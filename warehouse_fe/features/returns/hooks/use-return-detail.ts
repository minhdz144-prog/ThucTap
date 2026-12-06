'use client';
import { useCallback, useState } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { returnService } from '../services/return.service';
import type { ReturnAction } from '../types/return.types';
export function useReturnDetail({
  warehouseId,
  returnNo,
}: {
  warehouseId: number;
  returnNo: string;
}) {
  const { user, can } = useWmsSession();
  const [kind, setKind] = useState<ReturnAction | null>(null);
  const fetcher = useCallback(
    () => returnService.detail(returnNo, warehouseId),
    [returnNo, warehouseId]
  );
  const r = useScopedResource(
    `${user.id}:${warehouseId}:${returnNo}`,
    can(PERMISSION.OUTBOUND.RETURN),
    fetcher
  );
  const receipt = r.data;
  return { can, kind, setKind, r, receipt };
}
