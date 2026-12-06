'use client';
import { PERMISSION } from '@/constants';
import { useCallback, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { reportService } from '../services/report.service';
import { useReportFilters } from '../hooks/use-report-filters';
import type { ExpiryRisk } from '../types/report.types';
export function useInventoryMatrix({
  warehouseId,
  initialRisk,
}: {
  warehouseId?: number;
  initialRisk: ExpiryRisk;
}) {
  const { user, can, workingWarehouse } = useWmsSession();
  const f = useReportFilters(warehouseId);
  const [expiryRisk, setExpiryRisk] = useState<ExpiryRisk>(initialRisk);
  const { search, sku, location, page, limit } = f;
  const fetcher = useCallback(
    () =>
      reportService.inventory({
        warehouseId,
        expiryRisk,
        search: search.trim() || undefined,
        skuId: sku ? Number(sku) : undefined,
        locationId: location ? Number(location) : undefined,
        page,
        limit,
      }),
    [warehouseId, search, sku, location, page, limit, expiryRisk]
  );
  const resource = useScopedResource(
    `${user.id}:${warehouseId}:${search}:${sku}:${location}:${page}:${limit}:${expiryRisk}`,
    can(PERMISSION.REPORT.READ),
    fetcher
  );
  const summary = resource.data?.summary;
  return { can, workingWarehouse, f, expiryRisk, setExpiryRisk, search, resource, summary };
}
