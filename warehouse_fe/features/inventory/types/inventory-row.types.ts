import type { ExpiryStatus } from '@/constants';
import type { InventoryStockStatus } from '../utils/inventory-status';
export interface InventoryRow {
  id: string;
  code: string;
  product: string;
  category: string;
  batch: string;
  location: string;
  total: string;
  available: string;
  reserved: string;
  expiryDate: string;
  expiryStatus: ExpiryStatus;
  status: InventoryStockStatus;
}
