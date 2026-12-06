'use client';
import { useState } from 'react';
import type { LocationRow } from './use-warehouse-location-page';
import type { WarehouseLocation } from '../types/warehouse-location.types';

export function indexLocations(nodes: WarehouseLocation[]) {
  const locations = new Map<number, WarehouseLocation>();
  const visit = (items: WarehouseLocation[]) => {
    for (const item of items) {
      locations.set(item.id, item);
      visit(item.children ?? []);
    }
  };
  visit(nodes);
  return locations;
}

export function useLocationExplorer(
  tree: WarehouseLocation[],
  warehouseId: number | undefined,
  rows: LocationRow[],
  criteria: string,
  controlledId?: number | null
) {
  const [selection, setSelection] = useState<{
    warehouseId: number;
    id: number;
    criteria: string;
  } | null>(null);
  const index = indexLocations(tree);
  const localSelected =
    (selection && selection.warehouseId === warehouseId && selection.criteria === criteria
      ? index.get(selection.id)
      : undefined) ??
    rows[0]?.location ??
    null;
  const selected =
    controlledId === undefined
      ? localSelected
      : ((controlledId !== null ? index.get(controlledId) : null) ?? rows[0]?.location ?? null);
  const ancestors: WarehouseLocation[] = [];
  let parent = selected?.parentId ? index.get(selected.parentId) : undefined;
  while (parent) {
    ancestors.unshift(parent);
    parent = parent.parentId ? index.get(parent.parentId) : undefined;
  }
  return {
    selected,
    ancestors,
    locations: [...index.values()],
    select: (id: number) => {
      if (warehouseId !== undefined && index.has(id)) setSelection({ warehouseId, id, criteria });
    },
  };
}
