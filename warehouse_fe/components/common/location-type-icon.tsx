import { Grid2X2, LayoutGrid, Rows3, Columns3, Warehouse } from 'lucide-react';
import { LOCATION_TYPE, type LocationType } from '@/constants';
import { cn } from '@/lib/utils';

const icons = {
  [LOCATION_TYPE.ZONE]: LayoutGrid,
  [LOCATION_TYPE.AISLE]: Columns3,
  [LOCATION_TYPE.RACK]: Rows3,
  [LOCATION_TYPE.BIN]: Grid2X2,
};

export function LocationTypeIcon({ type, className }: { type?: LocationType; className?: string }) {
  const Icon = type ? icons[type] : Warehouse;
  return <Icon aria-hidden="true" className={cn('size-4 shrink-0', className)} />;
}
