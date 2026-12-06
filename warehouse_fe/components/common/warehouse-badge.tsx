'use client';

import { useWmsSession } from '@/features/auth/context/session-context';
import { StatusBadge } from './status-badge';

export function WarehouseBadge({
  warehouseId,
  name,
}: {
  warehouseId?: string | number;
  name?: string;
}) {
  const { warehouses } = useWmsSession();
  const label =
    name ||
    warehouses.find((warehouse) => warehouse.id === String(warehouseId))?.name ||
    `Kho #${warehouseId}`;
  return <StatusBadge status={label} tone="info" className="max-w-full whitespace-normal" />;
}
