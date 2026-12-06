import { type ReceiptStatus, RECEIPT_STATUS } from '@/constants';

import type { NamedOption } from '@/types/common';

export interface ReceiptLine {
  id: number;
  skuId: number;
  skuCode: string;
  skuName: string;
  uomId: number;
  uomCode: string;
  expectedQuantity: number;
  receivedQuantity: number | null;
  lotNo: string | null;
  manufacturedAt: string | null;
  expiryDate: string | null;
  note: string | null;
}

export interface Receipt {
  id: number;
  receiptNo: string;
  status: ReceiptStatus;
  supplier: NamedOption;
  warehouse: NamedOption;
  note: string | null;
  createdAt: string;
  confirmedAt: string | null;
  items: ReceiptLine[];
}

export interface CreateReceiptPayload {
  supplierId: number;
  warehouseId: number;
  receiptNo?: string;
  note?: string;
  items: Array<{
    skuId: number;
    uomId: number;
    expectedQuantity: number;
    lotNo?: string;
    manufacturedAt?: string;
    expiryDate?: string;
    note?: string;
  }>;
}

export interface ConfirmReceiptPayload {
  receiptId: number;
  warehouseId: number;
  receivedItems: Array<{
    lineId: number;
    skuId: number;
    uomId: number;
    receivedQuantity: number;
    lotNo?: string;
    manufacturedAt?: string;
    expiryDate?: string;
    locationId?: number;
  }>;
}

export interface ReceiptActionResult {
  receiptId: number;
  status: Exclude<ReceiptStatus, typeof RECEIPT_STATUS.DRAFT>;
}

export interface ReceiptOption {
  skuId: number;
  skuCode: string;
  skuName: string;
  isLotTracked: boolean;
  isExpiryTracked: boolean;
  uoms: Array<{ id: number; code: string; name: string; isBase: boolean; factorToBase: number }>;
}

export type InboundChoice = NamedOption;

export interface OpeningStockItem {
  skuId: number;
  locationId?: number;
  lotNo?: string;
  manufacturedAt?: string;
  expiryDate?: string;
  quantity: number;
}

export interface OpeningStockPreviewRow {
  rowNumber: number;
  skuCode: string;
  locationCode: string;
  lotNo: string;
  manufacturedAt: string;
  expiryDate: string;
  quantity: number;
  errors: string[];
  item?: OpeningStockItem;
}

export interface OpeningStockPreview {
  warehouseId: number;
  totalRows: number;
  errorRows: number;
  canImport: boolean;
  rows: OpeningStockPreviewRow[];
}

export interface OpeningStockImportResult {
  batchCode: string;
  warehouseId: number;
  totalItemsImported: number;
  items: Array<{
    skuId: number;
    skuCode: string;
    locationId: number;
    quantity: number;
    qtyOnHandAfter: number;
  }>;
}

export interface ReceiptList {
  items: Receipt[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  stats: Record<string, number>;
}
