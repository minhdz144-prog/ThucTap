'use client';

import { PERMISSION_QUERY_KEY, MODULE_FILTER, type ModuleFilter } from '@/constants';

import { parseModuleFilter } from '@/features/users/utils/permission-modules';
import { useSearchParams } from 'next/navigation';

export function usePermissionFilters() {
  const searchParams = useSearchParams();
  const query = searchParams.get(PERMISSION_QUERY_KEY.SEARCH) ?? '';
  const requestedFilter = parseModuleFilter(searchParams.get(PERMISSION_QUERY_KEY.ACCESS));
  // The overview only lists granted permissions; old "none" links fall back to all grants.
  const filter = requestedFilter === MODULE_FILTER.NONE ? MODULE_FILTER.ALL : requestedFilter;

  const updateFilters = (nextQuery: string, nextFilter: ModuleFilter) => {
    const url = new URL(window.location.href);
    if (nextQuery) url.searchParams.set(PERMISSION_QUERY_KEY.SEARCH, nextQuery);
    else url.searchParams.delete(PERMISSION_QUERY_KEY.SEARCH);
    if (nextFilter !== MODULE_FILTER.ALL)
      url.searchParams.set(PERMISSION_QUERY_KEY.ACCESS, nextFilter);
    else url.searchParams.delete(PERMISSION_QUERY_KEY.ACCESS);
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  };

  return {
    query,
    filter,
    setQuery: (value: string) => updateFilters(value, filter),
    setFilter: (value: ModuleFilter) => updateFilters(query, value),
    reset: () => updateFilters('', MODULE_FILTER.ALL),
  };
}
