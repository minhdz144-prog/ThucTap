import type { ExpiryRisk } from '@/constants';
export type { ExpiryRisk } from '@/constants';
export interface ReportPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
export interface InventoryReportRow {
  inventoryId: number;
  warehouseId: number;
  warehouseName: string;
  location: {
    id: number;
    code: string;
    fullPath: string | null;
    locationType: string;
    purpose: string;
  };
  sku: { id: number; skuCode: string; name: string; categoryName: string | null };
  lot: {
    id: number;
    lotNo: string;
    manufacturedAt: string | null;
    expiryDate: string | null;
    daysUntilExpiry: number | null;
    expiryStatus: Exclude<ExpiryRisk, 'ALL'>;
  } | null;
  qtyOnHand: number;
  qtyReserved: number;
  qtyAvailable: number;
  updatedAt: string;
}
export interface InventoryReport {
  summary: {
    totalWarehouseStock: number;
    totalReserved: number;
    totalAvailable: number;
    totalSkus: number;
    totalLots: number;
    expiring3DaysCount: number;
    expiring7DaysCount: number;
    expiredCount: number;
  };
  items: InventoryReportRow[];
  pagination: ReportPagination;
}
export interface LedgerEntry {
  id: number;
  transactionGroupId: string;
  entryKey: string;
  warehouseId: number;
  location: { id: number; code: string; fullPath: string | null };
  sku: { id: number; skuCode: string; name: string };
  lot: { id: number; lotNo: string; expiryDate: string | null } | null;
  movementType: { code: string; name: string; direction: string };
  referenceType: { code: string; name: string } | null;
  referenceId: string | null;
  referenceLineId: string | null;
  reversalOfId: string | null;
  qtyChange: number;
  qtyBefore: number;
  qtyAfter: number;
  note: string | null;
  createdAt: string;
  createdBy: number;
}
export interface LedgerReport {
  summary: {
    totalEntries: number;
    totalInQuantity: number;
    totalOutQuantity: number;
    netMovement: number;
  };
  entries: LedgerEntry[];
  pagination: ReportPagination;
}
export interface ReportQuery {
  expiryRisk?: ExpiryRisk;
  warehouseId?: number;
  page: number;
  limit: number;
  search?: string;
  skuId?: number;
  locationId?: number;
}
export interface LedgerQuery extends ReportQuery {
  lotId?: number;
  movementTypeCode?: string;
  referenceTypeCode?: string;
  referenceId?: string;
  fromDate?: string;
  toDate?: string;
}
export interface LedgerInitialFilter {
  warehouseId?: number;
  skuId?: number;
  locationId?: number;
  lotId?: number;
  lotNo?: string;
}
