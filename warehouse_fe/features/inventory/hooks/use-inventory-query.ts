'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { INVENTORY_ENDPOINT, PERMISSION } from '@/constants';
import { captureApiScope } from '@/lib/api-client';
import { useWmsSession } from '@/features/auth/context/session-context';
import { inventorySummaryCriteria } from '../utils/inventory-filters';
import { inventoryService } from '../services/inventory.service';
import type { InventoryFilters } from '../types/inventory.types';

export function useInventoryQuery(filters: InventoryFilters) {
  const { can, user, workingWarehouse } = useWmsSession();
  const client = useQueryClient();
  const scope = captureApiScope(INVENTORY_ENDPOINT, {
    warehouseId: workingWarehouse.id ?? undefined,
  });
  const prefix = ['api', user.id, workingWarehouse.key, 'inventory'] as const;
  const criteria = inventorySummaryCriteria(filters);
  const enabled = can(PERMISSION.INVENTORY.READ);
  const balances = useQuery({
    queryKey: [...prefix, 'list', filters],
    enabled,
    queryFn: ({ signal }) => inventoryService.list(filters, scope, signal),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === user.id && previousQuery.queryKey[2] === workingWarehouse.key
        ? previous
        : undefined,
  });
  const summary = useQuery({
    queryKey: [...prefix, 'summary', criteria],
    enabled,
    queryFn: ({ signal }) => inventoryService.summary(criteria, scope, signal),
  });
  const reload = async () => {
    await client.invalidateQueries({
      predicate: (query) =>
        query.queryKey[0] === 'api' &&
        query.queryKey[1] === user.id &&
        query.queryKey[2] === workingWarehouse.key,
    });
  };
  return { balances, summary, reload };
}
