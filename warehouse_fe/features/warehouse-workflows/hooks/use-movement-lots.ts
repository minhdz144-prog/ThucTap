'use client';
import { quantityFormatter, formatExpiry } from '../utils/movement-lot-options';
import { useCallback } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { inventoryService } from '@/features/inventory/services/inventory.service';
import { useScopedResource } from '@/hooks/use-scoped-resource';
export function useMovementLots({
  warehouseId,
  skuId,
  locationId,
  value,
  currentLotNo,
  required,
  onValueChange,
}: {
  warehouseId: number;
  skuId: string;
  locationId: string;
  value: string;
  currentLotNo: string;
  required: boolean;
  onValueChange: (lotId: string, lotNo: string) => void;
}) {
  const { user, can } = useWmsSession();
  const parsedSkuId = Number(skuId);
  const parsedLocationId = Number(locationId);
  const canRead = can(PERMISSION.INVENTORY.READ);
  const enabled =
    required &&
    canRead &&
    Number.isSafeInteger(parsedSkuId) &&
    parsedSkuId > 0 &&
    Number.isSafeInteger(parsedLocationId) &&
    parsedLocationId > 0;
  const fetchLots = useCallback(
    () => inventoryService.getAvailableLots(warehouseId, parsedSkuId, parsedLocationId),
    [warehouseId, parsedSkuId, parsedLocationId]
  );
  const resource = useScopedResource(
    `${user.id}:${warehouseId}:${parsedSkuId}:${parsedLocationId}:movement-lots`,
    enabled,
    fetchLots
  );
  const options = (resource.data ?? []).map((lot) => ({
    value: lot.lotId,
    label: `${lot.lotNo} · còn ${quantityFormatter.format(Number(lot.qtyAvailable))} · ${formatExpiry(lot.expiryDate)}`,
  }));
  if (value && !options.some((option) => option.value === value))
    options.unshift({
      value,
      label: `${currentLotNo || `Lô #${value}`} · không còn tồn khả dụng`,
    });

  const placeholder = !required
    ? 'SKU không quản lý lô'
    : !skuId
      ? 'Chọn mặt hàng trước'
      : !locationId
        ? 'Chọn vị trí nguồn trước'
        : !canRead
          ? 'Không có quyền xem tồn kho'
          : resource.loading
            ? 'Đang tải lô…'
            : options.length
              ? 'Chọn lô đang có tại nguồn'
              : 'Không có lô khả dụng tại nguồn';
  const selectLot = (lotId: string) => {
    const lot = resource.data?.find((item) => item.lotId === lotId);
    onValueChange(lotId, lot?.lotNo ?? currentLotNo);
  };
  return { enabled, resource, options, placeholder, selectLot };
}
