'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { inventoryFilterUrl, parseInventoryFilters } from '../utils/inventory-filters';
import type { InventoryFilters } from '../types/inventory.types';

export function useInventoryFilters(scopeKey: string) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const source = params.toString();
  const filters = useMemo(() => parseInventoryFilters(new URLSearchParams(source)), [source]);
  const [draft, setDraft] = useState({ source, value: filters.search ?? '' });
  // URL navigation discards the previous draft, including when Back revisits its source.
  if (draft.source !== source) setDraft({ source, value: filters.search ?? '' });
  const query = draft.source === source ? draft.value : (filters.search ?? '');
  const previousScope = useRef(scopeKey);
  const [scopeState, setScopeState] = useState<{ key: string; staleSource: string | null }>({
    key: scopeKey,
    staleSource: null,
  });
  if (scopeState.key !== scopeKey) setScopeState({ key: scopeKey, staleSource: source });
  const staleLocation = scopeState.key !== scopeKey || scopeState.staleSource === source;
  const effectiveFilters = useMemo(
    () => (staleLocation ? { ...filters, locationId: undefined, page: 1 } : filters),
    [filters, staleLocation]
  );
  const navigate = (patch: Partial<InventoryFilters>, replace = false) => {
    const next = inventoryFilterUrl(new URLSearchParams(source), {
      ...effectiveFilters,
      search: draft.source === source ? draft.value || undefined : filters.search,
      ...patch,
    });
    if (next !== source)
      router[replace ? 'replace' : 'push'](`${pathname}${next ? `?${next}` : ''}`, {
        scroll: false,
      });
  };
  useEffect(() => {
    if (previousScope.current !== scopeKey) {
      previousScope.current = scopeKey;
      const next = inventoryFilterUrl(new URLSearchParams(source), {
        ...filters,
        locationId: undefined,
        page: 1,
      });
      if (next !== source)
        router.replace(`${pathname}${next ? `?${next}` : ''}`, { scroll: false });
      return;
    }
    const canonical = inventoryFilterUrl(new URLSearchParams(source), effectiveFilters);
    if (canonical !== source)
      router.replace(`${pathname}${canonical ? `?${canonical}` : ''}`, { scroll: false });
    if (draft.source !== source || draft.value === (filters.search ?? '')) return;
    const timer = window.setTimeout(() => {
      const next = inventoryFilterUrl(new URLSearchParams(source), {
        ...effectiveFilters,
        search: draft.value || undefined,
        page: 1,
      });
      router.push(`${pathname}${next ? `?${next}` : ''}`, { scroll: false });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [source, scopeKey, draft, pathname, router, filters, effectiveFilters]);
  return {
    filters: effectiveFilters,
    query,
    setQuery: (value: string) => setDraft({ source, value }),
    update: (patch: Partial<InventoryFilters>) => navigate({ ...patch, page: 1 }),
    setPage: (page: number) => navigate({ page }),
    clear: () => {
      setDraft({ source, value: '' });
      navigate({
        search: undefined,
        locationId: undefined,
        skuId: undefined,
        expiry: undefined,
        stock: undefined,
        category: undefined,
        sort: 'updated',
        page: 1,
      });
    },
  };
}
