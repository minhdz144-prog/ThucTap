'use client';
import { toInventoryRows } from '../utils/inventory-rows';
import { useInventoryFilters } from '../hooks/use-inventory-filters';
import { useInventoryQuery } from '../hooks/use-inventory-query';
import { EXPIRY_STATUS, INVENTORY_STATUS } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useEffect } from 'react';
import axios from 'axios';
export function useInventoryPage() {
  const { can, user, workingWarehouse } = useWmsSession();
  const state = useInventoryFilters(`${user.id}:${workingWarehouse.key}`);
  const { balances: list, summary: overview, reload } = useInventoryQuery(state.filters);
  const balances = list.data?.items ?? [];
  const rows = toInventoryRows(balances);
  const loading = list.isPending || list.isFetching;
  const error =
    [list.error, overview.error]
      .filter((value) => value && !axios.isCancel(value))
      .map(getWmsErrorMessage)
      .join(' ') || null;
  const summary = overview.data;
  const totalLots = summary?.totalLots ?? 0;
  const nearExpiryLots = summary?.nearExpiryLots ?? 0;
  const expiredLots = summary?.expiredLots ?? 0;
  useEffect(() => {
    if (!list.data || list.isPlaceholderData) return;
    const lastPage = Math.max(1, list.data.pagination.totalPages);
    if (state.filters.page > lastPage) state.setPage(lastPage);
  }, [list.data, list.isPlaceholderData, state]);
  const expiryOptions = [
    { value: '', label: 'Tất cả hạn sử dụng' },
    { value: 'valid', label: EXPIRY_STATUS.VALID },
    { value: 'near', label: EXPIRY_STATUS.NEAR },
    { value: 'expired', label: EXPIRY_STATUS.EXPIRED },
    { value: 'untracked', label: EXPIRY_STATUS.UNTRACKED },
  ];
  const stockOptions = [
    { value: '', label: 'Tất cả mức tồn' },
    { value: 'empty', label: INVENTORY_STATUS.OUT_OF_STOCK },
    { value: 'low', label: INVENTORY_STATUS.LOW },
    { value: 'normal', label: INVENTORY_STATUS.NORMAL },
  ];
  return {
    can,
    workingWarehouse,
    state,
    list,
    overview,
    reload,
    balances,
    rows,
    loading,
    error,
    summary,
    totalLots,
    nearExpiryLots,
    expiredLots,
    expiryOptions,
    stockOptions,
  };
}
