'use client';
import { DEFAULT_PAGINATION, PERMISSION } from '@/constants';
import { useCallback, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { reportService } from '@/features/reports/services/report.service';
import { useReportFilters } from '@/features/reports/hooks/use-report-filters';
import { ledgerDateRange } from '@/features/reports/utils/report.utils';
import type { LedgerInitialFilter } from '@/features/reports/types/report.types';
export function useLedgerPage({
  warehouseId,
  initial,
}: {
  warehouseId?: number;
  initial: LedgerInitialFilter;
}) {
  const { can, user, workingWarehouse } = useWmsSession();
  const f = useReportFilters(warehouseId, initial);
  const [lot, setLot] = useState(initial.lotId);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { search, sku, location, page, limit } = f;
  const invalidDates = Boolean(from && to && from > to);
  const fetcher = useCallback(
    () =>
      reportService.ledger({
        warehouseId,
        search: search.trim() || undefined,
        skuId: sku ? Number(sku) : undefined,
        locationId: location ? Number(location) : undefined,
        lotId: lot,
        ...ledgerDateRange(from, to),
        page,
        limit,
      }),
    [warehouseId, search, sku, location, lot, from, to, page, limit]
  );
  const resource = useScopedResource(
    `${user.id}:${warehouseId}:${search}:${sku}:${location}:${lot}:${from}:${to}:${page}:${limit}`,
    can(PERMISSION.REPORT.READ) && !invalidDates,
    fetcher
  );
  const summary = resource.data?.summary;
  function clear() {
    f.setSearch('');
    f.setSku('');
    f.setLocation('');
    setLot(undefined);
    setFrom('');
    setTo('');
    f.setPage(DEFAULT_PAGINATION.PAGE);
  }
  return {
    can,
    workingWarehouse,
    f,
    lot,
    setLot,
    from,
    setFrom,
    to,
    setTo,
    search,
    sku,
    location,
    invalidDates,
    resource,
    summary,
    clear,
  };
}
