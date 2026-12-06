'use client';

import { useResourceRefresh } from '@/hooks/use-resource-refresh';
import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import { WORKFLOW_KIND, PERMISSION, LOCATION_TYPE, RECORD_STATUS } from '@/constants';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import type { Sku } from '@/features/master-data/types/master-data.types';
import { warehouseLocationService } from '@/features/locations/services/warehouse-location.service';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import { warehouseWorkflowService } from '@/features/warehouse-workflows/services/warehouse-workflow.service';
import {
  stockMovementSchema,
  putawaySuggestionSchema,
} from '@/features/warehouse-workflows/schemas/stock-movement';
import type {
  MovementForm,
  StockMovementPayload,
  WorkflowKind,
} from '@/features/warehouse-workflows/types/warehouse-workflow.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useAuthStore } from '@/stores/auth.store';

export const emptyMovementForm = (warehouseId: string): MovementForm => ({
  warehouseId,
  skuId: '',
  fromLocationId: '',
  toLocationId: '',
  quantity: '',
  lotId: '',
  lotNo: '',
  reference: '',
  note: '',
});

export function useStockMovement(kind: WorkflowKind, onOpenChange: (open: boolean) => void) {
  const {
    can,
    warehouses: workingWarehouses,
    workingWarehouse,
    setWorkingWarehouse,
  } = useWmsSession();
  const warehouseId = workingWarehouse.id ?? '';
  const [savedForm, setForm] = useState<MovementForm>(() => emptyMovementForm(warehouseId));
  // A header change immediately hides fields and options from the previous warehouse.
  const form = savedForm.warehouseId === warehouseId ? savedForm : emptyMovementForm(warehouseId);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useToastError(null);
  const [success, setSuccess] = useState(false);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [skuResult, setSkus] = useState<Sku[] | null>(null);
  const skus = skuResult ?? [];
  const [locationResult, setLocationResult] = useState<{
    warehouseId: string;
    items: WarehouseLocation[];
  } | null>(null);
  const isPutaway = kind === WORKFLOW_KIND.PUTAWAY;
  const allowed = can(isPutaway ? PERMISSION.PUTAWAY.CONFIRM : PERMISSION.TRANSFER.CREATE);
  const loadingOptions =
    skuResult === null || Boolean(warehouseId && locationResult?.warehouseId !== warehouseId);
  const warehouses = workingWarehouses
    .filter((item) => item.id !== null)
    .map((item) => ({ id: item.id, name: item.name }));
  const binLocations = (
    locationResult?.warehouseId === warehouseId ? locationResult.items : []
  ).filter(
    (location) =>
      location.isActive &&
      location.locationType === LOCATION_TYPE.BIN &&
      String(location.warehouseId) === warehouseId
  );
  const selectedSku = skus.find((item) => String(item.id) === form.skuId);
  const validation = stockMovementSchema.safeParse(form);
  const valid =
    allowed &&
    validation.success &&
    Boolean(selectedSku) &&
    (!selectedSku?.isLotTracked || Boolean(form.lotId && form.lotNo.trim())) &&
    [form.fromLocationId, form.toLocationId].every((id) =>
      binLocations.some((item) => String(item.id) === id)
    );
  const canSuggest =
    isPutaway && allowed && Boolean(selectedSku) && putawaySuggestionSchema.safeParse(form).success;

  useEffect(() => {
    let active = true;
    void masterDataService
      .getSkus()
      .then((items) => {
        if (active) setSkus(items.filter((item) => item.status === RECORD_STATUS.ACTIVE));
      })
      .catch((caught) => {
        if (active) {
          setSkus([]);
          setError(getWmsErrorMessage(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [setError]);

  useEffect(() => {
    if (!warehouseId) return;
    let active = true;
    void warehouseLocationService
      .getLocations(Number(warehouseId))
      .then((items) => {
        if (active) setLocationResult({ warehouseId, items });
      })
      .catch((caught) => {
        if (active) {
          setLocationResult({ warehouseId, items: [] });
          setError(getWmsErrorMessage(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [setError, warehouseId]);

  const refreshOptions = useCallback(async () => {
    if (!allowed) return;
    const [items, locations] = await Promise.all([
      masterDataService.getSkus(),
      warehouseId
        ? warehouseLocationService.getLocations(Number(warehouseId))
        : Promise.resolve([]),
    ]);
    setSkus(items.filter((item) => item.status === RECORD_STATUS.ACTIVE));
    if (warehouseId) setLocationResult({ warehouseId, items: locations });
  }, [allowed, warehouseId]);
  useResourceRefresh(allowed, refreshOptions);

  const set = (key: keyof MovementForm, value: string) => {
    if (pending.current) return;
    setError(null);
    setSuggested(null);
    setSuccess(false);
    if (key === 'warehouseId') {
      setForm(emptyMovementForm(value));
      setWorkingWarehouse(`warehouse:${value}`);
    } else
      setForm({
        ...form,
        [key]: value,
        ...(key === 'fromLocationId' ? { toLocationId: '', lotId: '', lotNo: '' } : {}),
        ...(key === 'skuId' ? { lotId: '', lotNo: '' } : {}),
      });
  };
  const sameContext = () =>
    (useAuthStore.getState().workingWarehouseKey ?? workingWarehouse.key) === workingWarehouse.key;

  const submit = async () => {
    if (pending.current || !valid || !validation.success || !sameContext()) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    const payload: StockMovementPayload = {
      ...validation.data,
      lotId: form.lotId ? Number(form.lotId) : undefined,
      lotNo: form.lotNo.trim() || undefined,
      ...(isPutaway
        ? { putawayNo: form.reference.trim() || undefined }
        : { transferNo: form.reference.trim() || undefined }),
      note: form.note.trim() || undefined,
    };
    try {
      if (isPutaway) await warehouseWorkflowService.confirmPutaway(payload);
      else await warehouseWorkflowService.createTransfer(payload);
      if (sameContext()) {
        setSuccess(true);
        showToastMessage(
          'success',
          isPutaway ? 'Đã xác nhận cất hàng.' : 'Đã tạo phiếu điều chuyển.'
        );
      }
    } catch (caught) {
      if (sameContext()) setError(getWmsErrorMessage(caught));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const suggest = async () => {
    const parsed = putawaySuggestionSchema.safeParse(form);
    if (pending.current || !canSuggest || !parsed.success || !sameContext()) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await warehouseWorkflowService.suggestPutaway(parsed.data);
      if (!sameContext()) return;
      const candidate = result.recommendedLocations.find(
        (item) =>
          String(item.locationId) !== form.fromLocationId &&
          item.availableCapacity >= parsed.data.quantity &&
          binLocations.some((location) => location.id === item.locationId)
      );
      if (candidate) {
        setForm({ ...form, toLocationId: String(candidate.locationId) });
        setSuggested(
          `Ô kệ gợi ý: ${candidate.fullPath || candidate.code}. Kiểm tra trước khi xác nhận.`
        );
      } else setSuggested('Không có ô kệ BIN đủ sức chứa cho số lượng này.');
    } catch (caught) {
      if (sameContext()) setError(getWmsErrorMessage(caught));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const close = () => {
    if (!pending.current) onOpenChange(false);
  };
  return {
    form,
    busy,
    error,
    success: savedForm.warehouseId === warehouseId && success,
    suggested: savedForm.warehouseId === warehouseId ? suggested : null,
    warehouses,
    skus,
    binLocations,
    loadingOptions,
    isPutaway,
    set,
    setLot: (lotId: string, lotNo: string) => {
      if (!pending.current) setForm({ ...form, lotId, lotNo });
    },
    valid,
    canSuggest,
    handleLocationChange: (key: 'fromLocationId' | 'toLocationId', value: string) =>
      set(key, value),
    submit,
    suggest,
    close,
  };
}
