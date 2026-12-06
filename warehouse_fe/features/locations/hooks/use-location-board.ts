'use client';
import { LOCATION_TYPE } from '@/constants';
import { useState } from 'react';
import type { WarehouseLocation } from '../types/warehouse-location.types';
import type { LocationStockSummary } from '../services/location-stock.service';
import { binState, type BinState } from '../utils/location-stock';
import { indexLocations } from '../hooks/use-location-explorer';
export function useLocationBoard({
  root,
  summaries,
}: {
  root: WarehouseLocation[];
  summaries?: LocationStockSummary[];
}) {
  const [filter, setFilter] = useState<BinState | 'all'>('all'),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(20);
  const bins = [...indexLocations(root).values()].filter(
    (row) => row.locationType === LOCATION_TYPE.BIN
  );
  const rows = bins.filter((row) => filter === 'all' || binState(row, summaries) === filter);
  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  return { filter, setFilter, setPage, pageSize, setPageSize, bins, rows, safePage };
}
