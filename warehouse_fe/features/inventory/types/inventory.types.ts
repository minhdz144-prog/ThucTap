export interface InventoryLot {
  id: number | string;
  lotNo: string;
  manufacturedAt?: string | null;
  expiryDate: string | null;
}

export interface InventoryReservation {
  id: number | string;
  referenceId: string;
  quantity: number | string;
  status: string;
  reservedAt: string;
  expiresAt: string | null;
  releasedAt: string | null;
}

export interface InventoryBalance {
  sku?: {
    id: number | string;
    skuCode: string;
    name: string;
    category?: { name: string } | null;
    skuUoms?: Array<{ uom: { code: string; name: string } }>;
  };
  location?: { id: number | string; code: string; fullPath: string | null };
  isBlocked?: boolean;
  id: number | string;
  warehouseId: number | string;
  locationId: number | string;
  skuId: number | string;
  lotId: number | string | null;
  qtyOnHand: number | string;
  qtyReserved: number | string;
  qtyAvailable: number | string;
  lot: InventoryLot | null;
}

export interface InventoryFilters {
  locationId?: string;
  skuId?: string;
  search?: string;
  expiry?: 'valid' | 'near' | 'expired' | 'untracked';
  stock?: 'normal' | 'low' | 'empty';
  category?: string;
  sort?: 'updated' | 'expiry' | 'sku';
  page: number;
  pageSize: number;
}

export interface InventorySummary {
  totalBalances: number;
  totalSkus: number;
  totalLots: number;
  nearExpiryLots: number;
  expiredLots: number;
  validLots: number;
  untrackedLots: number;
  asOfDate: string;
  categories: string[];
}

export interface InventoryDetail extends InventoryBalance {
  sku?: {
    id: number | string;
    skuCode: string;
    name: string;
    skuUoms?: Array<{ uom: { code: string; name: string } }>;
  };
  location?: {
    id: number | string;
    code: string;
    fullPath: string | null;
  };
  reservations: InventoryReservation[];
}

export interface InventoryListResponse {
  items: InventoryBalance[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface AvailableInventoryLot {
  inventoryId: string;
  lotId: string;
  lotNo: string;
  expiryDate: string | null;
  qtyAvailable: number | string;
}
