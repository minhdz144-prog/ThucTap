'use client';

import { DEFAULT_PAGINATION, LOCATION_TYPE } from '@/constants';

import { useState } from 'react';
import { useWarehouseCatalogs } from '@/hooks/use-warehouse-catalogs';
import type { LedgerInitialFilter } from '../types/report.types';
// Shared catalog lookups are optional: REPORT.READ alone can still search reports.
export function useReportFilters(
  warehouseId: number | undefined,
  initial: LedgerInitialFilter = {}
) {
  const [search, setSearch] = useState('');
  const [sku, setSku] = useState(String(initial.skuId ?? ''));
  const [location, setLocation] = useState(String(initial.locationId ?? ''));
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE);
  const [limit, setLimit] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const options = useWarehouseCatalogs(warehouseId);
  const update = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(DEFAULT_PAGINATION.PAGE);
  };
  const selects = [
    ...(options.skus.data
      ? [
          {
            label: 'SKU',
            value: sku,
            onChange: update(setSku),
            options: [
              { value: '', label: 'Tất cả SKU' },
              ...options.skus.data.map((s) => ({
                value: String(s.id),
                label: `${s.skuCode} · ${s.name}`,
              })),
            ],
          },
        ]
      : []),
    ...(options.locations.data
      ? [
          {
            label: 'Ô kệ',
            value: location,
            onChange: update(setLocation),
            options: [
              { value: '', label: 'Tất cả vị trí' },
              ...options.locations.data
                .filter((l) => l.locationType === LOCATION_TYPE.BIN)
                .map((l) => ({
                  value: String(l.id),
                  label: l.fullPath || l.code,
                })),
            ],
          },
        ]
      : []),
  ];
  return {
    search,
    sku,
    location,
    page,
    limit,
    setPage,
    setLimit,
    setSku,
    setLocation,
    update,
    setSearch,
    selects,
    query: {
      warehouseId,
      search: search.trim() || undefined,
      skuId: sku ? Number(sku) : undefined,
      locationId: location ? Number(location) : undefined,
      page,
      limit,
    },
    filterError: options.skus.error || options.locations.error,
    retryOptions: () => {
      void options.skus.reload();
      void options.locations.reload();
    },
    pagination: (total: number) => ({
      total,
      page,
      pageSize: limit,
      onPageChange: setPage,
      onPageSizeChange: (n: number) => {
        setLimit(n);
        setPage(DEFAULT_PAGINATION.PAGE);
      },
    }),
  };
}
