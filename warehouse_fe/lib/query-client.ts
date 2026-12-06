import { QueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { API_QUERY_MAX_RETRIES, API_QUERY_RETRY_DELAY } from '@/constants/app';
import { useAuthStore } from '@/stores/auth.store';
import { RESOURCE_REFRESH_INTERVAL } from '@/lib/resource-refresh';
import { GLOBAL_API_SCOPE } from '@/lib/api-warehouse';

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= API_QUERY_MAX_RETRIES || axios.isCancel(error)) return false;
  if (error instanceof DOMException && error.name === 'AbortError') return false;
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status !== undefined && status >= 400 && status < 500)
      return status === 408 || status === 429;
  }
  return true;
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetryQuery,
        retryDelay: (attempt) => API_QUERY_RETRY_DELAY * 2 ** attempt,
        staleTime: 0,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        refetchInterval: RESOURCE_REFRESH_INTERVAL,
        refetchIntervalInBackground: false,
      },
      mutations: { retry: false },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient(): QueryClient {
  // Each server render gets its own cache; browser requests share one client.
  if (typeof window === 'undefined') return createQueryClient();
  if (!browserQueryClient) {
    browserQueryClient = createQueryClient();
    useAuthStore.subscribe((current, previous) => {
      if (current.user?.id !== previous.user?.id) {
        clearQueryCache();
      } else if (current.workingWarehouseKey !== previous.workingWarehouseKey) {
        const filters = {
          predicate: (query: { queryKey: readonly unknown[] }) =>
            query.queryKey[0] !== 'api' || query.queryKey[2] !== GLOBAL_API_SCOPE,
        };
        void browserQueryClient?.cancelQueries(filters);
        browserQueryClient?.removeQueries(filters);
      }
    });
  }
  return browserQueryClient;
}

export function clearQueryCache(): void {
  browserQueryClient?.clear();
}
