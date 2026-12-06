'use client';
import { useCallback, useState } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useReportFilters } from '@/features/reports/hooks/use-report-filters';
import { returnService } from '../services/return.service';
export function useReturnsList({ warehouseId }: { warehouseId?: number }) {
  const { user, can, workingWarehouse } = useWmsSession();
  const f = useReportFilters(warehouseId);
  const { search, sku, location, page, limit } = f;
  const [fromDate, setFromDate] = useState(''),
    [toDate, setToDate] = useState(''),
    [create, setCreate] = useState(false),
    [selected, setSelected] = useState<{ no: string; warehouseId: number } | null>(null);
  const fetcher = useCallback(
    () =>
      returnService.list({
        warehouseId,
        page,
        limit,
        search: search.trim() || undefined,
        skuId: sku ? Number(sku) : undefined,
        locationId: location ? Number(location) : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      }),
    [warehouseId, page, limit, search, sku, location, fromDate, toDate]
  );
  const dateError =
    fromDate && toDate && fromDate > toDate
      ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'
      : undefined;
  const resource = useScopedResource(
    `${user.id}:${warehouseId}:${page}:${limit}:${search}:${sku}:${location}:${fromDate}:${toDate}`,
    can(PERMISSION.REPORT.READ) && !dateError,
    fetcher
  );
  return {
    can,
    workingWarehouse,
    f,
    search,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    create,
    setCreate,
    selected,
    setSelected,
    dateError,
    resource,
  };
}
