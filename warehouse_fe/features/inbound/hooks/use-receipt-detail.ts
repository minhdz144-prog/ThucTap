'use client';

import { PERMISSION, WAREHOUSE_SCOPE, RECEIPT_STATUS } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { inboundService } from '@/features/inbound/services/inbound.service';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useCallback, useState } from 'react';

export function useReceiptDetail({
  receiptId,
  initialWarehouseId,
}: {
  receiptId: number;
  initialWarehouseId: number;
}) {
  const { can, user, warehouses, workingWarehouse } = useWmsSession();
  const allowed = can(PERMISSION.INBOUND.CREATE);
  const linkedWarehouse =
    workingWarehouse.key === WAREHOUSE_SCOPE.ALL &&
    Number.isSafeInteger(initialWarehouseId) &&
    initialWarehouseId > 0 &&
    warehouses.some((warehouse) => warehouse.id === String(initialWarehouseId))
      ? String(initialWarehouseId)
      : '';
  const warehouseId = workingWarehouse.id ?? linkedWarehouse;
  const enabled =
    allowed && Boolean(warehouseId) && Number.isSafeInteger(receiptId) && receiptId > 0;
  const fetchReceipt = useCallback(
    () => inboundService.getReceipt(receiptId, Number(warehouseId)),
    [receiptId, warehouseId]
  );
  const resource = useScopedResource(
    `${user.id}:${workingWarehouse.key}:${warehouseId}:${receiptId}`,
    enabled,
    fetchReceipt
  );

  const [putawayOpen, setPutawayOpen] = useState(false);
  const canPutaway =
    enabled &&
    resource.data?.status === RECEIPT_STATUS.CONFIRMED &&
    can(PERMISSION.PUTAWAY.CONFIRM) &&
    can(PERMISSION.SKU.READ) &&
    can(PERMISSION.LOCATION.READ);
  return {
    putaway: {
      allowed: canPutaway,
      open: putawayOpen && canPutaway,
      warehouseId: Number(warehouseId),
      receiptId,
      show: () => {
        if (canPutaway) setPutawayOpen(true);
      },
      close: () => setPutawayOpen(false),
      saved: async () => {
        setPutawayOpen(false);
        await resource.reload();
      },
    },
    allowed,
    warehouseId,
    receipt: resource.data ?? null,
    loadingReceipt: resource.loading,
    error: resource.error,
    reload: resource.reload,
  };
}
