'use client';
import { useOperationFilters } from '@/hooks/use-operation-filters';
import { useOperationQuery } from '@/hooks/use-operation-query';
import { OUTBOUND_ENDPOINTS } from '@/constants';
import { PERMISSION, WAREHOUSE_SCOPE } from '@/constants';
import { useEffect, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { outboundService } from '../services/outbound.service';
import type { OutboundOrder } from '../types/outbound.types';
import { useOutboundSelection } from '../hooks/use-outbound-selection';
export function useOutboundList({
  listState,
}: {
  listState: ReturnType<typeof useOperationFilters>;
}) {
  const { can, workingWarehouse, warehouses } = useWmsSession();
  const hasScope = workingWarehouse.key !== WAREHOUSE_SCOPE.UNASSIGNED;
  const canRead = hasScope && can(PERMISSION.OUTBOUND.READ);
  const [tab, setTab] = useState<'orders' | 'picking'>('orders');
  const [pickingVisited, setPickingVisited] = useState(false);
  const selectTab = (value: 'orders' | 'picking') => {
    if (value === 'picking') setPickingVisited(true);
    setTab(value);
  };
  const [pickingRevision, setPickingRevision] = useState(0);
  const { query, setQuery, setPage } = listState;
  const { page, pageSize } = listState.filters;
  const status = listState.filters.status ?? '';
  const setStatus = (status: string) => listState.update({ status: status || undefined });
  const setPageSize = (pageSize: number) => listState.update({ pageSize });
  const { selected, setSelected, linkedTab, setStep } = useOutboundSelection();
  const resource = useOperationQuery(
    OUTBOUND_ENDPOINTS.ORDERS,
    listState.filters,
    canRead,
    outboundService.listPage
  );
  useEffect(() => {
    const lastPage = Math.max(1, resource.data?.pagination.totalPages ?? 1);
    if (resource.data && page > lastPage) setPage(lastPage);
  }, [resource.data, page, setPage]);
  const stats = resource.data?.stats;
  const hasFilters = Boolean(
    query.trim() || status || listState.filters.onlyMine || listState.filters.overdue
  );
  const clearFilters = listState.clear;
  const changed = () => {
    void resource.reload();
    setPickingRevision((previous) => previous + 1);
  };
  const onCreated = (order: OutboundOrder) => {
    setSelected({ id: order.id, warehouseId: order.warehouseId });
    changed();
  };
  return {
    can,
    workingWarehouse,
    warehouses,
    hasScope,
    canRead,
    tab,
    pickingVisited,
    selectTab,
    pickingRevision,
    query,
    setQuery,
    setPage,
    page,
    pageSize,
    status,
    setStatus,
    setPageSize,
    selected,
    setSelected,
    linkedTab,
    setStep,
    resource,
    stats,
    hasFilters,
    clearFilters,
    changed,
    onCreated,
  };
}
