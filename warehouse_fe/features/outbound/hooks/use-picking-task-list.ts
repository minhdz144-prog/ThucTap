'use client';
import { useCallback, useState } from 'react';
import { PERMISSION, DEFAULT_PAGINATION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import type { PickTask } from '../types/outbound.types';
import { outboundService } from '../services/outbound.service';
export function usePickingTaskList({
  warehouseId,
  revision,
}: {
  warehouseId?: number;
  revision: number;
}) {
  const { user, can, warehouses } = useWmsSession();
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('');
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE),
    [pageSize, setPageSize] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const [selected, setSelected] = useState<{ id: number; warehouseId: number } | null>(null);
  const fetch = useCallback(
    () =>
      outboundService.listPickTasks({
        warehouseId,
        page,
        pageSize,
        search: search.trim() || undefined,
        status: status || undefined,
      }),
    [warehouseId, page, pageSize, search, status]
  );
  const r = useScopedResource(
    [user.id, warehouseId, page, pageSize, search, status, revision].join(':'),
    can(PERMISSION.OUTBOUND.READ),
    fetch
  );
  const fetchDetail = useCallback(
    () => outboundService.getPickTask(selected!.id, selected!.warehouseId),
    [selected]
  );
  const detail = useScopedResource(
    `${user.id}:${selected?.warehouseId}:pick:${selected?.id}:${revision}`,
    selected !== null && can(PERMISSION.OUTBOUND.READ),
    fetchDetail
  );
  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setPage(1);
  };
  const warehouseName = (task: PickTask) =>
    task.order?.warehouse?.name ??
    warehouses.find((warehouse) => warehouse.id === String(task.order?.warehouseId))?.name ??
    '—';
  const selectTask = (task: PickTask) => {
    if (task.order) setSelected({ id: task.id, warehouseId: task.order.warehouseId });
  };
  return {
    search,
    setSearch,
    status,
    setStatus,
    page,
    setPage,
    pageSize,
    setPageSize,
    selected,
    setSelected,
    r,
    detail,
    clearFilters,
    warehouseName,
    selectTask,
  };
}
