'use client';
import { EXPIRY_RISK, PERMISSION } from '@/constants';
import { useCallback } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { reportService } from '../services/report.service';
export function useExpirySummary(enabled = true) {
  const { user, workingWarehouse, can } = useWmsSession();
  const warehouseId = Number(workingWarehouse.id);
  const fetcher = useCallback(
    () => reportService.inventory({ warehouseId, page: 1, limit: 1, expiryRisk: EXPIRY_RISK.ALL }),
    [warehouseId]
  );
  return useScopedResource(
    `${user.id}:${workingWarehouse.id}:expiry`,
    enabled && Boolean(workingWarehouse.id) && can(PERMISSION.REPORT.READ),
    fetcher
  );
}
