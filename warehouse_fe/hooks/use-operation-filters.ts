'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { operationFilterUrl, parseOperationFilters } from '@/lib/operation-filters';
import type { OperationFilters } from '@/lib/operation-filters';

export function useOperationFilters(scopeKey: string, statuses: readonly string[]) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const source = params.toString();
  const filters = useMemo(
    () => parseOperationFilters(new URLSearchParams(source), statuses),
    [source, statuses]
  );
  const [draft, setDraft] = useState({ source, value: filters.search ?? '' });
  // URL navigation discards the previous draft, including when Back revisits its source.
  if (draft.source !== source) setDraft({ source, value: filters.search ?? '' });
  const query = draft.source === source ? draft.value : (filters.search ?? '');
  const previousScope = useRef(scopeKey);
  const navigate = (patch: Partial<OperationFilters>, replace = false) => {
    const next = operationFilterUrl(new URLSearchParams(source), {
      ...filters,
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
      const next = operationFilterUrl(new URLSearchParams(source), { ...filters, page: 1 });
      if (next !== source)
        router.replace(`${pathname}${next ? `?${next}` : ''}`, { scroll: false });
      return;
    }
    const canonical = operationFilterUrl(new URLSearchParams(source), filters);
    if (canonical !== source)
      router.replace(`${pathname}${canonical ? `?${canonical}` : ''}`, { scroll: false });
    if (draft.source !== source || draft.value === (filters.search ?? '')) return;
    const timer = window.setTimeout(() => {
      const next = operationFilterUrl(new URLSearchParams(source), {
        ...filters,
        search: draft.value || undefined,
        page: 1,
      });
      router.push(`${pathname}${next ? `?${next}` : ''}`, { scroll: false });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [source, scopeKey, draft, pathname, router, filters]);
  return {
    filters,
    query,
    setQuery: (value: string) => setDraft({ source, value }),
    update: (patch: Partial<OperationFilters>) => navigate({ ...patch, page: 1 }),
    setPage: (page: number) => navigate({ page }),
    clear: () => {
      setDraft({ source, value: '' });
      navigate({
        search: undefined,
        onlyMine: undefined,
        overdue: undefined,
        activeOnly: undefined,
        status: undefined,
        page: 1,
      });
    },
  };
}
