'use client';
import { useCallback, useState } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useWarehouseCatalogs } from '@/hooks/use-warehouse-catalogs';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { cycleCountService } from '../services/cycle-count.service';
import type { CycleCountStatus } from '../types/cycle-count.types';
export function useCycleCountList({ warehouseId }: { warehouseId?: number }) {
  const { user, can, workingWarehouse } = useWmsSession();
  const [status, setStatus] = useState(''),
    [locationId, setLocation] = useState(''),
    [fromDate, setFrom] = useState(''),
    [toDate, setTo] = useState(''),
    [page, setPage] = useState(1),
    [limit, setLimit] = useState(10),
    [create, setCreate] = useState(false),
    [selected, setSelected] = useState<{ id: string; warehouseId: number } | null>(null);
  const catalogs = useWarehouseCatalogs(warehouseId, can(PERMISSION.STOCK.ADJUST));
  const dateError =
    fromDate && toDate && fromDate > toDate
      ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'
      : undefined;
  const fetcher = useCallback(
    () =>
      cycleCountService.list({
        warehouseId: warehouseId === undefined ? undefined : String(warehouseId),
        page,
        limit,
        status: (status || undefined) as CycleCountStatus | undefined,
        locationId: locationId || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      }),
    [warehouseId, page, limit, status, locationId, fromDate, toDate]
  );
  const r = useScopedResource(
    `${user.id}:${warehouseId}:${page}:${limit}:${status}:${locationId}:${fromDate}:${toDate}`,
    can(PERMISSION.STOCK.READ) && !dateError,
    fetcher
  );
  const update = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  return {
    can,
    workingWarehouse,
    status,
    setStatus,
    locationId,
    setLocation,
    fromDate,
    setFrom,
    toDate,
    setTo,
    page,
    setPage,
    limit,
    setLimit,
    create,
    setCreate,
    selected,
    setSelected,
    catalogs,
    dateError,
    r,
    update,
  };
}
