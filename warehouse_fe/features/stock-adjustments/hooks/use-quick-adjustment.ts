'use client';
import { useCallback, useState } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { inventoryService } from '@/features/inventory/services/inventory.service';
export function useQuickAdjustment({ id }: { id: string }) {
  const { user, can, workingWarehouse } = useWmsSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const fetcher = useCallback(() => inventoryService.get(id), [id]);
  const resource = useScopedResource(
    `${user.id}:${workingWarehouse.key}:adjust:${id}`,
    open && can(PERMISSION.INVENTORY.READ) && can(PERMISSION.STOCK.ADJUST),
    fetcher
  );
  return { can, workingWarehouse, open, setOpen, busy, setBusy, resource };
}
