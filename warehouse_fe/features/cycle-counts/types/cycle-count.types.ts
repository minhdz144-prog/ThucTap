import type { ReportPagination } from '@/features/reports/types/report.types';
import type { CountStatus, AdjustmentStatus } from '@/constants';
export type CycleCountStatus = CountStatus;
export type CycleCountAction = 'submit' | 'approve' | 'reject' | 'cancel';
export interface CountAdjustment {
  id: string;
  status: AdjustmentStatus;
  createdBy: string;
  createdByName: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}
export interface CycleCountSummary {
  id: string;
  warehouseId: string;
  locationId: string;
  status: CycleCountStatus;
  createdBy: string;
  createdByName: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
  adjustment: CountAdjustment | null;
}
export interface CycleCountRow extends CycleCountSummary {
  locationCode: string;
  itemCount: number;
}
export interface CountItem {
  id: string;
  inventoryId: string;
  locationId: string;
  locationCode: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  lotId: string | null;
  lotNo: string | null;
  systemQuantity: number;
  systemVersion: number;
  countedQuantity: number | null;
  variance: number | null;
}
export interface CycleCount extends CycleCountSummary {
  location: { id: string; code: string; locationType: string; fullPath: string | null };
  items: CountItem[];
}
export interface CycleCountList {
  items: CycleCountRow[];
  pagination: ReportPagination;
}
export interface CycleCountQuery {
  warehouseId?: string;
  page: number;
  limit: number;
  status?: CycleCountStatus;
  locationId?: string;
  fromDate?: string;
  toDate?: string;
}
export interface StartCountPayload {
  warehouseId: string;
  locationId: string;
}
export interface SubmitCountPayload {
  warehouseId: string;
  items: Array<{ itemId: string; countedQuantity: number }>;
}
