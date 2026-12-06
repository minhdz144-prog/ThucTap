'use client';
import { PERMISSION, ACTION_OUTCOME } from '@/constants';
import { useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useWarehouseCatalogs } from '@/hooks/use-warehouse-catalogs';
import { useOutboundAction } from '@/hooks/use-warehouse-action';
import { cycleCountService } from '../services/cycle-count.service';
import { countLocations } from '../utils/cycle-count.utils';
export function useCountStart({
  warehouseId,
  onClose,
  onSaved,
}: {
  warehouseId: number;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { can } = useWmsSession();
  const catalogs = useWarehouseCatalogs(warehouseId);
  const action = useOutboundAction(warehouseId, onSaved);
  const [locationId, setLocationId] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [uncertain, setUncertain] = useState(false);
  async function submit() {
    if (action.busy || uncertain || !confirmed) return;
    if (
      !countLocations(catalogs.locations.data ?? [], warehouseId).some(
        (l) => String(l.id) === locationId
      )
    ) {
      action.validationError(new Error('Chọn khu vực hoặc ô kệ đang hoạt động trong kho.'));
      return;
    }
    const result = await action.run(
      PERMISSION.STOCK.ADJUST,
      'Đã tạo đợt kiểm kê.',
      () => cycleCountService.start({ warehouseId: String(warehouseId), locationId }),
      true
    );
    if (result === ACTION_OUTCOME.SAVED) onClose();
    if (result === ACTION_OUTCOME.UNKNOWN) {
      setUncertain(true);
      await onSaved();
    }
  }
  return {
    can,
    catalogs,
    action,
    locationId,
    setLocationId,
    confirmed,
    setConfirmed,
    uncertain,
    submit,
  };
}
