'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { locationStockService } from '../services/location-stock.service';
export function useLocationStockItems({
  warehouseId,
  locationId,
}: {
  warehouseId: number;
  locationId: number;
}) {
  const { user, can, workingWarehouse } = useWmsSession();
  const [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10);
  const allowed = can(PERMISSION.INVENTORY.READ) && can(PERMISSION.LOCATION.READ);
  const stock = useQuery({
    queryKey: [
      'api',
      user.id,
      workingWarehouse.key,
      'bin-stock',
      String(warehouseId),
      String(locationId),
      page,
      pageSize,
    ],
    enabled: allowed,
    queryFn: ({ signal }) =>
      locationStockService.items(warehouseId, locationId, page, pageSize, signal),
  });
  return { page, setPage, pageSize, setPageSize, allowed, stock };
}
