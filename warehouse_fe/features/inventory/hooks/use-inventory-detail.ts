'use client';
import { useCallback, useState } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { inventoryService } from '../services/inventory.service';
export function useInventoryDetail({ id }: { id: string }) {
  const { user, can, workingWarehouse } = useWmsSession();
  const [open, setOpen] = useState(false);
  const fetch = useCallback(async () => {
    const data = await inventoryService.get(id);
    if (workingWarehouse.id && String(data.warehouseId) !== String(workingWarehouse.id))
      throw new Error('Dòng tồn không thuộc kho đang chọn.');
    return data;
  }, [id, workingWarehouse.id]);
  const r = useScopedResource(
    `${user.id}:${workingWarehouse.id}:${id}`,
    open && can(PERMISSION.INVENTORY.READ),
    fetch
  );
  const location =
    r.data?.location?.fullPath || r.data?.location?.code || `Vị trí #${r.data?.locationId ?? '—'}`;
  return { can, open, setOpen, r, location };
}
