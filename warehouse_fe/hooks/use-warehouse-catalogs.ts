'use client';

import { PERMISSION, RECORD_STATUS, LOCATION_TYPE, LOCATION_PURPOSE } from '@/constants';

import { useCallback } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import { warehouseLocationService } from '@/features/locations/services/warehouse-location.service';
export function useWarehouseCatalogs(warehouseId: number | undefined, enabled = true) {
  const { user, can } = useWmsSession();
  const fetchSkus = useCallback(() => masterDataService.getSkus(), []);
  const fetchLocations = useCallback(
    () => warehouseLocationService.getLocations(warehouseId),
    [warehouseId]
  );
  const skus = useScopedResource(
    `${user.id}:${warehouseId}:skus`,
    enabled && can(PERMISSION.SKU.READ),
    fetchSkus
  );
  const locations = useScopedResource(
    `${user.id}:${warehouseId}:locations`,
    enabled && can(PERMISSION.LOCATION.READ),
    fetchLocations
  );
  return {
    skus,
    locations,
    activeSkus: (skus.data ?? []).filter((s) => s.status === RECORD_STATUS.ACTIVE),
    bins: (locations.data ?? []).filter(
      (l) =>
        (warehouseId === undefined || l.warehouseId === warehouseId) &&
        l.locationType === LOCATION_TYPE.BIN &&
        l.isActive
    ),
    staging: (locations.data ?? []).filter(
      (l) =>
        (warehouseId === undefined || l.warehouseId === warehouseId) &&
        l.locationType === LOCATION_TYPE.BIN &&
        l.purpose === LOCATION_PURPOSE.STAGING &&
        l.isActive
    ),
  };
}
