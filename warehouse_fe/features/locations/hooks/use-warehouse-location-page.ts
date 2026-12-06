'use client';

import { useResourceRefresh } from '@/hooks/use-resource-refresh';
import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import {
  FILTER_LABEL,
  DEFAULT_PAGINATION,
  LANGUAGE,
  WAREHOUSE_SCOPE,
  WAREHOUSE_EDITOR_KIND,
  LOCATION_PURPOSE,
  PERMISSION,
  LOCATION_TYPE,
  LOCATION_CHILD_TYPE,
} from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import type { LocationForm, WarehouseForm } from '@/features/locations/schemas/warehouse-location';
import {
  locationFormSchema,
  warehouseFormSchema,
} from '@/features/locations/schemas/warehouse-location';
import { warehouseLocationService } from '@/features/locations/services/warehouse-location.service';
import type {
  LocationType,
  Warehouse,
  WarehouseLocation,
} from '@/features/locations/types/warehouse-location.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useAuthStore } from '@/stores/auth.store';
import { useCallback, useEffect, useRef, useState } from 'react';

type Editor =
  | { kind: typeof WAREHOUSE_EDITOR_KIND.WAREHOUSE; item?: Warehouse }
  | {
      kind: typeof WAREHOUSE_EDITOR_KIND.LOCATION;
      item?: WarehouseLocation;
      parent?: WarehouseLocation;
    };
type Deletion =
  | { kind: typeof WAREHOUSE_EDITOR_KIND.WAREHOUSE; item: Warehouse }
  | { kind: typeof WAREHOUSE_EDITOR_KIND.LOCATION; item: WarehouseLocation };

export interface LocationRow {
  location: WarehouseLocation;
  depth: number;
  hasChildren: boolean;
}

function flattenTree(
  nodes: WarehouseLocation[],
  collapsed: ReadonlySet<number>,
  depth = 0
): LocationRow[] {
  return nodes.flatMap((location) => [
    { location, depth, hasChildren: Boolean(location.children?.length) },
    ...(collapsed.has(location.id)
      ? []
      : flattenTree(location.children ?? [], collapsed, depth + 1)),
  ]);
}

export function useWarehouseLocationPage() {
  const { can, workingWarehouse, warehouses: assignedWarehouses } = useWmsSession();
  const scopeKey = useRef(useAuthStore.getState().workingWarehouseKey);
  const scopeIsCurrent = useCallback(
    () => scopeKey.current === useAuthStore.getState().workingWarehouseKey,
    []
  );
  const showWarehouseList = workingWarehouse.key === WAREHOUSE_SCOPE.ALL;
  const canViewWarehouse = can(PERMISSION.WAREHOUSE.READ) || can(PERMISSION.LOCATION.READ);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [details, setDetails] = useState<{
    item: Warehouse;
    mode: 'view' | 'edit';
  } | null>(null);
  const [treeResult, setTreeResult] = useState<{
    warehouseId: number;
    items: WarehouseLocation[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [treeLoading, setTreeLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useToastError(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>(FILTER_LABEL.ALL_LEVELS);
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const [warehouseForm, setWarehouseForm] = useState<WarehouseForm>({
    code: '',
    name: '',
    address: '',
  });
  const [locationForm, setLocationForm] = useState<LocationForm>({
    code: '',
    purpose: LOCATION_PURPOSE.STORAGE,
    maxWeight: '',
    maxVolume: '',
    isPickable: true,
    canPutaway: true,
    canStore: true,
  });

  const loadWarehouses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = can(PERMISSION.WAREHOUSE.READ)
        ? await warehouseLocationService.getWarehouses()
        : can(PERMISSION.LOCATION.READ)
          ? Array.from(
              new Map(
                (await warehouseLocationService.getLocations())
                  .filter((location) => location.warehouse)
                  .map((location) => [location.warehouseId, location.warehouse as Warehouse])
              ).values()
            )
          : [];
      const assignedIds = new Set(assignedWarehouses.map((warehouse) => warehouse.id));
      const globallyAssigned = assignedWarehouses.some(
        (warehouse) => warehouse.key === WAREHOUSE_SCOPE.ALL
      );
      if (!scopeIsCurrent()) return;
      setWarehouses(
        result.filter((warehouse) => globallyAssigned || assignedIds.has(String(warehouse.id)))
      );
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [setError, can, assignedWarehouses, scopeIsCurrent]);

  useResourceRefresh(canViewWarehouse, loadWarehouses);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadWarehouses(), 0);
    return () => window.clearTimeout(timer);
  }, [loadWarehouses]);

  const warehouseId = showWarehouseList ? details?.item.id : Number(workingWarehouse.id);
  const selectedId = warehouses.some((warehouse) => warehouse.id === warehouseId)
    ? (warehouseId ?? null)
    : null;
  const selectedWarehouse = warehouses.find((warehouse) => warehouse.id === selectedId) ?? null;
  const selectedIdRef = useRef(selectedId);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);
  const tree = treeResult?.warehouseId === selectedId ? treeResult.items : [];
  const treeRequest = useRef(0);
  const readOnly = showWarehouseList && details?.mode === 'view';

  const loadTree = useCallback(
    async (id: number) => {
      if (!can(PERMISSION.LOCATION.READ)) return;
      const request = ++treeRequest.current;
      setTreeLoading(true);
      setError(null);
      try {
        const items = await warehouseLocationService.getTree(id);
        if (!scopeIsCurrent() || request !== treeRequest.current || selectedIdRef.current !== id)
          return;
        setTreeResult({ warehouseId: id, items });
      } catch (requestError) {
        if (request !== treeRequest.current || selectedIdRef.current !== id) return;
        setError(getWmsErrorMessage(requestError));
        setTreeResult({ warehouseId: id, items: [] });
      } finally {
        if (request === treeRequest.current) setTreeLoading(false);
      }
    },
    [can, scopeIsCurrent, setError]
  );

  useEffect(() => {
    if (selectedId === null) return;
    const timer = window.setTimeout(() => void loadTree(selectedId), 0);
    return () => window.clearTimeout(timer);
  }, [loadTree, selectedId]);

  const refreshTree = useCallback(async () => {
    if (selectedId !== null) await loadTree(selectedId);
  }, [selectedId, loadTree]);
  useResourceRefresh(can(PERMISSION.LOCATION.READ) && selectedId !== null, refreshTree);

  const editRequest = useRef(0);
  const openDetails = async (item: Warehouse, mode: 'view' | 'edit') => {
    if (!scopeIsCurrent()) return;
    if (!showWarehouseList || !warehouses.some((warehouse) => warehouse.id === item.id)) return;
    if (mode === 'edit' ? !can(PERMISSION.WAREHOUSE.UPDATE) : !canViewWarehouse) return;
    const request = ++editRequest.current;
    try {
      const fresh = can(PERMISSION.WAREHOUSE.READ)
        ? await warehouseLocationService.getWarehouse(item.id)
        : item;
      if (!scopeIsCurrent() || request !== editRequest.current) return;
      selectedIdRef.current = fresh.id;
      setDetails({ item: fresh, mode });
      setWarehouses((current) =>
        current.map((warehouse) => (warehouse.id === fresh.id ? fresh : warehouse))
      );
      setWarehouseForm({ code: fresh.code, name: fresh.name, address: fresh.address ?? '' });
      setQuery('');
      setTypeFilter(FILTER_LABEL.ALL_LEVELS);
      setPage(DEFAULT_PAGINATION.PAGE);
      setCollapsed(new Set());
      setTreeResult(null);
      setError(null);
    } catch (requestError) {
      if (request === editRequest.current) setError(getWmsErrorMessage(requestError));
    }
  };

  const closeDetails = () => {
    if (busy) return;
    ++editRequest.current;
    ++treeRequest.current;
    selectedIdRef.current = null;
    setDetails(null);
    setTreeResult(null);
    setTreeLoading(false);
    setError(null);
  };
  const openWarehouse = async (item?: Warehouse) => {
    if (!scopeIsCurrent()) return;
    if (!can(item ? PERMISSION.WAREHOUSE.UPDATE : PERMISSION.WAREHOUSE.CREATE)) return;
    const request = ++editRequest.current;
    try {
      if (item) item = await warehouseLocationService.getWarehouse(item.id);
      if (!scopeIsCurrent() || request !== editRequest.current) return;
      setWarehouseForm(
        item
          ? { code: item.code, name: item.name, address: item.address ?? '' }
          : { code: '', name: '', address: '' }
      );
      setError(null);
      setEditor({ kind: WAREHOUSE_EDITOR_KIND.WAREHOUSE, item });
    } catch (e) {
      if (request === editRequest.current) setError(getWmsErrorMessage(e));
    }
  };

  const openLocation = async (item?: WarehouseLocation, parent?: WarehouseLocation) => {
    if (!scopeIsCurrent()) return;
    if (
      readOnly ||
      !can(item ? PERMISSION.LOCATION.UPDATE : PERMISSION.LOCATION.CREATE) ||
      !selectedWarehouse
    )
      return;
    if ((item && item.warehouseId !== selectedId) || (parent && parent.warehouseId !== selectedId))
      return;
    const request = ++editRequest.current;
    try {
      if (item) item = await warehouseLocationService.getLocation(item.id);
      if (!scopeIsCurrent() || request !== editRequest.current) return;
      setLocationForm(
        item
          ? {
              code: item.code,
              purpose: item.purpose,
              maxWeight: item.maxWeight === null ? '' : String(item.maxWeight),
              maxVolume: item.maxVolume === null ? '' : String(item.maxVolume),
              isPickable: item.isPickable,
              canPutaway: item.canPutaway ?? true,
              canStore: item.canStore ?? true,
            }
          : {
              code: '',
              purpose: LOCATION_PURPOSE.STORAGE,
              maxWeight: '',
              maxVolume: '',
              isPickable: true,
              canPutaway: true,
              canStore: true,
            }
      );
      setError(null);
      setEditor({ kind: WAREHOUSE_EDITOR_KIND.LOCATION, item, parent });
    } catch (e) {
      if (request === editRequest.current) setError(getWmsErrorMessage(e));
    }
  };

  const save = async () => {
    const activeEditor =
      editor ??
      (details?.mode === 'edit'
        ? ({ kind: WAREHOUSE_EDITOR_KIND.WAREHOUSE, item: details.item } as const)
        : null);
    if (!activeEditor || busy || readOnly || !scopeIsCurrent()) return;
    const permission =
      activeEditor.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE
        ? activeEditor.item
          ? PERMISSION.WAREHOUSE.UPDATE
          : PERMISSION.WAREHOUSE.CREATE
        : activeEditor.item
          ? PERMISSION.LOCATION.UPDATE
          : PERMISSION.LOCATION.CREATE;
    if (!can(permission)) return;
    setError(null);
    setBusy(true);
    try {
      if (activeEditor.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE) {
        const parsed = warehouseFormSchema.parse(warehouseForm);
        const item = activeEditor.item
          ? await warehouseLocationService.updateWarehouse(activeEditor.item.id, {
              name: parsed.name,
              address: parsed.address,
            })
          : await warehouseLocationService.createWarehouse(parsed);
        await loadWarehouses();
        if (details?.item.id === item.id) setDetails({ item, mode: details.mode });
      } else {
        if (!selectedWarehouse) return;
        const parsed = locationFormSchema.parse(locationForm);
        const numberOrNull = (value: string) => (value.trim() === '' ? null : Number(value));
        const maxWeight = numberOrNull(parsed.maxWeight);
        const maxVolume = numberOrNull(parsed.maxVolume);
        if (
          (maxWeight !== null && (!Number.isFinite(maxWeight) || maxWeight < 0)) ||
          (maxVolume !== null && (!Number.isFinite(maxVolume) || maxVolume < 0))
        ) {
          setError('Sức chứa phải là số không âm.');
          return;
        }
        const payload = {
          code: parsed.code,
          purpose: parsed.purpose,
          maxWeight,
          maxVolume,
          isPickable: parsed.isPickable,
          canPutaway: parsed.canPutaway,
          canStore: parsed.canStore,
        };
        if (activeEditor.item)
          await warehouseLocationService.updateLocation(activeEditor.item.id, payload);
        else
          await warehouseLocationService.createLocation({
            ...payload,
            warehouseId: selectedWarehouse.id,
            parentId: activeEditor.parent?.id,
            locationType: activeEditor.parent
              ? LOCATION_CHILD_TYPE[
                  activeEditor.parent.locationType as Exclude<
                    LocationType,
                    typeof LOCATION_TYPE.BIN
                  >
                ]
              : LOCATION_TYPE.ZONE,
          });
        await loadTree(selectedWarehouse.id);
      }
      showToastMessage(
        'success',
        activeEditor.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE
          ? 'Đã lưu thông tin kho.'
          : 'Đã lưu vị trí kho.'
      );
      setEditor(null);
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async () => {
    if (
      !deletion ||
      busy ||
      readOnly ||
      !scopeIsCurrent() ||
      !can(
        deletion.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE
          ? PERMISSION.WAREHOUSE.DELETE
          : PERMISSION.LOCATION.DELETE
      )
    )
      return;
    setBusy(true);
    setError(null);
    try {
      if (deletion.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE) {
        await warehouseLocationService.deactivateWarehouse(deletion.item.id);
        await loadWarehouses();
        if (details?.item.id === deletion.item.id) setDetails(null);
      } else {
        await warehouseLocationService.deactivateLocation(deletion.item.id);
        if (selectedId !== null) await loadTree(selectedId);
      }
      showToastMessage(
        'success',
        deletion.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE
          ? 'Đã vô hiệu hóa kho.'
          : 'Đã vô hiệu hóa vị trí kho.'
      );
      setDeletion(null);
      setPage(DEFAULT_PAGINATION.PAGE);
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const rows = flattenTree(
    tree,
    query || typeFilter !== FILTER_LABEL.ALL_LEVELS ? new Set() : collapsed
  );
  const filtered = rows.filter(
    ({ location }) =>
      (typeFilter === FILTER_LABEL.ALL_LEVELS || location.locationType === typeFilter) &&
      `${location.code} ${location.fullPath ?? ''} ${location.purpose}`
        .toLocaleLowerCase(LANGUAGE.VI)
        .includes(query.toLocaleLowerCase(LANGUAGE.VI))
  );

  return {
    can,
    canViewWarehouse,
    showWarehouseList,
    details,
    readOnly,
    openDetails,
    closeDetails,
    loadWarehouses,
    warehouses,
    selectedWarehouse,
    selectedId,
    tree,
    rows: filtered.slice((page - 1) * pageSize, page * pageSize),
    total: filtered.length,
    loading,
    treeLoading: treeLoading || (selectedId !== null && treeResult?.warehouseId !== selectedId),
    busy,
    error,
    query,
    typeFilter,
    page,
    pageSize,
    editor,
    deletion,
    warehouseForm,
    locationForm,
    collapsed,
    setQuery: (value: string) => {
      setQuery(value);
      setPage(DEFAULT_PAGINATION.PAGE);
    },
    setTypeFilter: (value: string) => {
      setTypeFilter(value);
      setPage(DEFAULT_PAGINATION.PAGE);
    },
    setPage,
    setPageSize: (value: number) => {
      setPageSize(value);
      setPage(DEFAULT_PAGINATION.PAGE);
    },
    setEditor,
    setDeletion,
    setWarehouseForm,
    setLocationForm,
    openWarehouse,
    openLocation,
    save,
    deactivate,
    toggleCollapsed: (id: number) =>
      setCollapsed((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    refresh: () => (selectedId === null ? loadWarehouses() : loadTree(selectedId)),
  };
}
