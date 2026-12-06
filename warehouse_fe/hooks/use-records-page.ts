'use client';

import { DEFAULT_PAGINATION, LANGUAGE } from '@/constants';

import { useState } from 'react';

interface FilterSet<T> {
  label: string;
  options: string[];
  key?: keyof T;
}

export function useRecordsPage<T extends object>({
  rows,
  filterSets,
  searchKeys,
}: {
  rows: T[];
  filterSets: FilterSet<T>[];
  searchKeys: Array<keyof T>;
}) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(() => filterSets.map((set) => set.options[0]));
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const normalized = query.trim().toLocaleLowerCase(LANGUAGE.VI);
  const filtered = rows.filter((row) => {
    const matchesQuery =
      !normalized ||
      searchKeys.some((key) =>
        String(row[key] ?? '')
          .toLocaleLowerCase(LANGUAGE.VI)
          .includes(normalized)
      );
    const matchesFilters = filterSets.every(
      (set, index) =>
        !set.key ||
        filters[index] === set.options[0] ||
        String(row[set.key] ?? '') === filters[index]
    );
    return matchesQuery && matchesFilters;
  });
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);
  const selects = filterSets.map((set, index) => ({
    label: set.label,
    options: set.options,
    value: filters[index],
    onChange: (value: string) => {
      setPage(DEFAULT_PAGINATION.PAGE);
      setFilters((current) =>
        current.map((item, itemIndex) => (itemIndex === index ? value : item))
      );
    },
  }));
  return { query, setQuery, page, setPage, pageSize, setPageSize, filtered, paginated, selects };
}
