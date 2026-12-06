'use client';
import { useCallback, useState } from 'react';
import { DEFAULT_PAGINATION, PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { reportService } from '@/features/reports/services/report.service';
import type { InventoryReportRow } from '@/features/reports/types/report.types';
export function useLedgerDetail({ row }: { row: InventoryReportRow }) {
  const { user, can, workingWarehouse } = useWmsSession();
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE);
  const [limit, setLimit] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const allowed =
    can(PERMISSION.REPORT.READ) &&
    (!workingWarehouse.id || Number(workingWarehouse.id) === row.warehouseId);
  const fetcher = useCallback(
    () =>
      reportService.ledger({
        warehouseId: row.warehouseId,
        skuId: row.sku.id,
        locationId: row.location.id,
        lotId: row.lot?.id,
        page,
        limit,
      }),
    [row.warehouseId, row.sku.id, row.location.id, row.lot?.id, page, limit]
  );
  const resource = useScopedResource(
    `${user.id}:${workingWarehouse.key}:${row.warehouseId}:${row.sku.id}:${row.location.id}:${row.lot?.id}:${page}:${limit}`,
    allowed,
    fetcher
  );
  return { page, setPage, limit, setLimit, allowed, resource };
}
