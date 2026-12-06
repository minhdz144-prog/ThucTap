export type { WorkflowKind } from '@/constants';
export interface WorkflowRow {
  code: string;
  sku: string;
  product: string;
  lot: string;
  from: string;
  to: string;
  quantity: string;
  createdAt: string;
  status: string;
}

export interface StockMovementPayload {
  warehouseId: number;
  fromLocationId: number;
  toLocationId: number;
  skuId: number;
  lotId?: number;
  lotNo?: string;
  quantity: number;
  putawayNo?: string;
  transferNo?: string;
  note?: string;
}

export interface MovementForm {
  warehouseId: string;
  skuId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: string;
  lotId: string;
  lotNo: string;
  reference: string;
  note: string;
}

export interface PutawaySuggestions {
  recommendedLocations: Array<{
    locationId: number;
    fullPath: string | null;
    code: string;
    availableCapacity: number;
    isRecommended: boolean;
  }>;
}
export interface MovementLineInput {
  skuId: number;
  fromLocationId: number;
  toLocationId: number;
  quantity: number;
  lotId?: number;
  lotNo?: string;
  uomId?: number;
}
export interface MovementLineDraft {
  key: number;
  skuId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: string;
  lotId: string;
  lotNo: string;
  uomId: string;
}
export interface MovementDocumentInput {
  destinationWarehouseId?: number;
  warehouseId: number;
  taskNo: string;
  receiptId?: number;
  note?: string;
  items: MovementLineInput[];
}
export interface MovementDocument {
  destinationWarehouseId?: number | null;
  id: number;
  taskNo: string;
  warehouseId: number;
  receiptId: number | null;
  note: string | null;
  status: string;
  createdAt: string;
  items: Array<
    MovementLineInput & {
      id: number;
      requestedQuantity: number | string;
      uom?: { code: string; name: string } | null;
      sku: { skuCode: string; name: string };
      lot: { lotNo: string } | null;
      fromLocation: { code: string; fullPath: string | null };
      toLocation: { code: string; fullPath: string | null };
    }
  >;
}
export interface MovementList {
  items: MovementDocument[];
  pagination: { total: number; page: number; pageSize: number; totalPages: number };
  stats: Record<string, number>;
}
export interface PendingStock {
  id: number;
  skuId: number;
  lotId: number | null;
  locationId: number;
  qtyAvailable: number | string;
  sku: { skuCode: string; name: string };
  lot: { lotNo: string } | null;
  location: { code: string };
}
