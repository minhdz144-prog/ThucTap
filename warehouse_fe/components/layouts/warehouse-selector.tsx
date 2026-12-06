'use client';

import { FilterSelect } from '@/components/ui/filter-select';
import type { WorkingWarehouse } from '@/features/auth/context/session-context';
import { Warehouse } from 'lucide-react';

export function WarehouseSelector({
  value,
  options,
  onValueChange,
  mobile = false,
}: {
  value: WorkingWarehouse;
  options: WorkingWarehouse[];
  onValueChange: (value: string) => void;
  mobile?: boolean;
}) {
  return (
    <FilterSelect
      label="Chọn kho"
      value={value.key}
      options={options.map((warehouse) => ({ value: warehouse.key, label: warehouse.name }))}
      onChange={onValueChange}
      icon={Warehouse}
      align={mobile ? 'center' : 'end'}
      className={mobile ? 'max-w-[calc(100vw-184px)] min-w-0 px-2.5' : 'min-w-[230px]'}
    />
  );
}
