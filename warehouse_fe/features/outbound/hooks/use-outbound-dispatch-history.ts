'use client';
import { useCallback, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { PERMISSION } from '@/constants';
import { outboundService } from '../services/outbound.service';
import type { OutboundOrder } from '../types/outbound.types';
export function useOutboundDispatchHistory({ order }: { order: OutboundOrder }) {
  const { user, can } = useWmsSession();
  const [page, setPage] = useState(1);
  const fetcher = useCallback(
    () => outboundService.dispatchHistory(String(order.id), String(order.warehouseId), page),
    [order.id, order.warehouseId, page]
  );
  const history = useScopedResource(
    `${user.id}:${order.warehouseId}:${order.id}:${order.progress.shippedQuantity}:${page}`,
    can(PERMISSION.OUTBOUND.READ),
    fetcher
  );
  return { page, setPage, history };
}
