import type { InventoryDetail } from '@/features/inventory/types/inventory.types';
import type { AdjustmentStatus } from '@/constants';
export interface StockAdjustment {
  id: string;
  inventoryId: string;
  systemQuantity: string;
  countedQuantity: string;
  reason: string;
  status: AdjustmentStatus;
  createdBy: string;
  createdAt: string;
  creator: { id: string; fullName: string | null };
  inventory: InventoryDetail;
}

export type StockAdjustmentReviewAction = 'approve' | 'reject';
