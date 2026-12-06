'use client';
import { useCallback, useRef } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useWarehouseCatalogs } from '@/hooks/use-warehouse-catalogs';
import { outboundService } from '../services/outbound.service';
import { useOutboundAction } from '@/hooks/use-warehouse-action';
export function useOutboundDetail({
  id,
  warehouseId,
  onChanged,
}: {
  id: number;
  warehouseId: number;
  onChanged: () => void;
}) {
  const { user, can } = useWmsSession();
  const bodyRef = useRef<HTMLDivElement>(null);
  const fetcher = useCallback(() => outboundService.get(id, warehouseId), [id, warehouseId]);
  const resource = useScopedResource(
    `${user.id}:${warehouseId}:${id}`,
    can(PERMISSION.OUTBOUND.READ),
    fetcher
  );
  const actions = useOutboundAction(warehouseId, async () => {
    onChanged();
    await resource.reload();
  });
  const options = useWarehouseCatalogs(warehouseId);
  const order = resource.data;
  return { can, bodyRef, resource, actions, options, order };
}
