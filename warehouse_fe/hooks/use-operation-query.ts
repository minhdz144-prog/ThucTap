'use client';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useWmsSession } from '@/features/auth/context/session-context';
import { captureApiScope, type ApiReadScope } from '@/lib/api-client';
import type { OperationFilters } from '@/lib/operation-filters';
export function useOperationQuery<T>(
  endpoint: string,
  filters: OperationFilters,
  enabled: boolean,
  fetcher: (filters: OperationFilters, scope: ApiReadScope, signal?: AbortSignal) => Promise<T>
) {
  const { user, workingWarehouse } = useWmsSession();
  const scope = useMemo(
    () => ({
      ...captureApiScope(endpoint),
      userId: user.id,
      warehouseKey: workingWarehouse.key,
    }),
    [endpoint, user.id, workingWarehouse.key]
  );
  const result = useQuery({
    queryKey: ['api', user.id, workingWarehouse.key, endpoint, filters],
    enabled,
    queryFn: ({ signal }) => fetcher(filters, scope, signal),
  });
  return {
    ...result,
    reload: async () => {
      await result.refetch();
    },
  };
}
