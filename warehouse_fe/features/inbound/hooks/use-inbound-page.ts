'use client';

import { INBOUND_ENDPOINTS } from '@/constants';
import { useOperationFilters } from '@/hooks/use-operation-filters';
import { useOperationQuery } from '@/hooks/use-operation-query';

import { FILTER_VALUE, PERMISSION, RECEIPT_STATUS } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import { inboundService } from '@/features/inbound/services/inbound.service';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useCallback, useEffect } from 'react';
import { useScopedResource } from '@/hooks/use-scoped-resource';

const RECEIPT_STATUSES = Object.values(RECEIPT_STATUS);

export function useInboundPage() {
  const { can, user, workingWarehouse } = useWmsSession();
  const warehouseId = workingWarehouse.id ?? '';
  const listState = useOperationFilters(`${user.id}:${workingWarehouse.key}`, RECEIPT_STATUSES);
  const allowed = can(PERMISSION.INBOUND.CREATE);

  const fetchSuppliers = useCallback(() => inboundService.getSupplierOptions(), []);
  const supplierOptions = useScopedResource(
    `${user.id}:${workingWarehouse.key}:inbound-suppliers`,
    allowed,
    fetchSuppliers
  );
  const suppliers = supplierOptions.data ?? [];

  const list = useOperationQuery(
    INBOUND_ENDPOINTS.RECEIPT_LIST,
    listState.filters,
    allowed,
    inboundService.listPage
  );
  const receipts = list.data?.items ?? [];
  const stats = list.data?.stats;
  useEffect(() => {
    const lastPage = Math.max(1, list.data?.pagination.totalPages ?? 1);
    if (list.data && listState.filters.page > lastPage) listState.setPage(lastPage);
  }, [list.data, listState]);
  return {
    can,
    suppliers,
    warehouseId,
    receipts,
    clearFilters: listState.clear,
    query: listState.query,
    setQuery: listState.setQuery,
    statusFilter: listState.filters.status ?? FILTER_VALUE.ALL_STATUSES,
    setStatusFilter: (status: string) =>
      listState.update({ status: status === FILTER_VALUE.ALL_STATUSES ? undefined : status }),
    page: listState.filters.page,
    setPage: listState.setPage,
    pageSize: listState.filters.pageSize,
    setPageSize: (pageSize: number) => listState.update({ pageSize }),
    loading: supplierOptions.loading,
    listLoading: list.isPending || list.isFetching,
    error: supplierOptions.error || (list.error ? getWmsErrorMessage(list.error) : null),
    allowed,
    loadReceipts: list.reload,
    filtered: receipts,
    visible: receipts,
    total: list.data?.pagination.total ?? 0,
    confirmed: stats?.[RECEIPT_STATUS.CONFIRMED] ?? 0,
    drafts: stats?.[RECEIPT_STATUS.DRAFT] ?? 0,
  };
}
