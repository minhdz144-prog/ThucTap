import { type RecordStatus, type LocationType, type LocationPurpose } from '@/constants';

import type { WarehouseSummary } from '@/types/warehouse';

export interface Warehouse extends WarehouseSummary {
  address: string | null;
  status: RecordStatus;
}

export type { LocationType } from '@/constants';
export type { LocationPurpose } from '@/constants';

export interface WarehouseLocation {
  id: number;
  warehouseId: number;
  parentId: number | null;
  locationType: LocationType;
  code: string;
  fullPath: string | null;
  purpose: LocationPurpose;
  maxWeight: number | null;
  maxVolume: number | null;
  isPickable: boolean;
  canPutaway?: boolean;
  canStore?: boolean;
  isActive: boolean;
  warehouse?: Warehouse;
  children?: WarehouseLocation[];
}

export interface WarehousePayload {
  code: string;
  name: string;
  address?: string;
}

export interface LocationPayload {
  warehouseId: number;
  parentId?: number;
  locationType: LocationType;
  code: string;
  purpose: LocationPurpose;
  maxWeight?: number | null;
  maxVolume?: number | null;
  isPickable: boolean;
  canPutaway?: boolean;
  canStore?: boolean;
}
