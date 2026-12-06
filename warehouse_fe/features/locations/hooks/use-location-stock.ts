'use client';
import { useQuery } from '@tanstack/react-query';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { locationStockService } from '../services/location-stock.service';
export function useLocationStock(warehouseId?: number) {
  const { user, workingWarehouse, can } = useWmsSession();
  const allowed = can(PERMISSION.INVENTORY.READ) && can(PERMISSION.LOCATION.READ);
  const query = useQuery({
    queryKey: ['api', user.id, workingWarehouse.key, 'location-stock', String(warehouseId)],
    enabled: allowed && warehouseId !== undefined,
    queryFn: ({ signal }) => locationStockService.summary(warehouseId!, signal),
  });
  return {
    ...query,
    allowed,
    summaries: allowed && !query.isPending && !query.error ? query.data?.items : undefined,
  };
}
