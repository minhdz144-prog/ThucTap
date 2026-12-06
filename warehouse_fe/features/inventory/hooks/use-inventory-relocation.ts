'use client';
import { useState } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { warehouseLocationService } from '@/features/locations/services/warehouse-location.service';
import { isOutboundContextCurrent } from '@/hooks/use-warehouse-action';
import { showToastMessage } from '@/lib/toast-message';
import { getWmsErrorMessage } from '@/lib/api-error';
import type { InventoryBalance } from '../types/inventory.types';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import { relocationTarget } from '../utils/inventory-relocation';
export function useInventoryRelocation(balance: InventoryBalance, locations: WarehouseLocation[]) {
  const { can, user, workingWarehouse } = useWmsSession();
  const [loadedLocations, setLoadedLocations] = useState<WarehouseLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);
  const permitted = can(PERMISSION.TRANSFER.CREATE);
  const { warehouseId, purpose, target, enabled } = permitted
    ? relocationTarget(balance, locations, loadedLocations, workingWarehouse)
    : { warehouseId: 0, purpose: undefined, target: undefined, enabled: false };
  function openTransfer() {
    if (loading) return;
    if (!purpose || locations.length) {
      setOpen(true);
      return;
    }
    setLoading(true);
    void warehouseLocationService
      .getLocations(warehouseId)
      .then((rows) => {
        if (!isOutboundContextCurrent(user.id, warehouseId, workingWarehouse.id)) return;
        setLoadedLocations(rows);
        setOpen(true);
      })
      .catch((error: unknown) => showToastMessage('error', getWmsErrorMessage(error)))
      .finally(() => setLoading(false));
  }
  return {
    can,
    loading,
    open,
    setOpen,
    savedId,
    setSavedId,
    warehouseId,
    target,
    enabled,
    openTransfer,
  };
}
