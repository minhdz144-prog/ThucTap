import type { ReportPagination, LedgerQuery } from '@/features/reports/types/report.types';
import {
  RETURN_DISPOSITION,
  type ReturnDisposition,
  type ReturnStatus,
  type ReturnEventKind,
} from '@/constants';
export type { ReturnDisposition } from '@/constants';
export interface ReturnMetadata {
  kind: 'WMS_RETURN';
  version: 1;
  event: ReturnEventKind;
  originalOrderNo: string;
  fingerprint: string;
  disposition?: ReturnDisposition;
  reason?: string;
  note?: string;
  operationNo?: string;
  receiptEntryId?: string;
  stockEntryId?: string;
}
export interface ReturnItem {
  receiptEntryId: string;
  orderLineId: string | null;
  skuId: number;
  skuCode: string;
  lotId: number | null;
  lotNo: string | null;
  returnedQuantity: number;
  quantityExact: string;
  disposition: ReturnDisposition | null;
  targetLocationId: number;
  targetLocationCode: string;
  qcProcessedQuantity: number;
  qcRemainingQuantity: number;
  destroyedQuantity: number;
}
export interface ReturnEvent {
  ledgerId: string;
  movementType: string;
  quantity: string;
  locationId: string;
  createdAt: string;
  createdBy: string;
  metadata: ReturnMetadata | null;
  legacyNote: string | null;
}
export interface ReturnReceipt {
  returnNo: string;
  originalOrderNo: string | null;
  warehouseId: number;
  transactionGroupId: string | null;
  status: ReturnStatus;
  returnReason: string | null;
  note: string | null;
  legacyUnlinked: boolean;
  receivedAt: string;
  createdBy: { id: string; username: string };
  items: ReturnItem[];
  inspectionEvents: ReturnEvent[];
  replayed: boolean;
}
export interface ReturnQuotaLine {
  orderLineId: string;
  skuId: number;
  skuCode: string;
  lotId: number | null;
  lotNo: string | null;
  shippedQuantity: string;
  returnedQuantity: string;
  remainingQuantity: string;
}
export interface ReturnQuota {
  orderId: string;
  originalOrderNo: string;
  warehouseId: number;
  legacyUnlinkedCount: number;
  items: ReturnQuotaLine[];
}
export interface ReceiveReturnPayload {
  warehouseId: number;
  returnNo: string;
  originalOrderNo: string;
  returnReason: string;
  note?: string;
  items: Array<{
    orderLineId: string;
    skuId: number;
    lotId?: number;
    returnedQuantity: number;
    disposition: ReturnDisposition;
    targetLocationId: number;
  }>;
}
export interface ReturnQcPayload {
  warehouseId: number;
  operationNo: string;
  note?: string;
  items: Array<{
    receiptEntryId: string;
    quantity: number;
    disposition: Exclude<ReturnDisposition, typeof RETURN_DISPOSITION.QC_PENDING>;
    targetLocationId: number;
  }>;
}
export interface ReturnReversePayload {
  warehouseId: number;
  operationNo: string;
  reason: string;
}
export interface ReturnDestroyPayload extends ReturnReversePayload {
  items: Array<{ stockEntryId: string; quantity: number }>;
}
export type ReturnAction = 'qc' | 'destroy' | 'reverse';
export type ReturnActionPayload = ReturnQcPayload | ReturnDestroyPayload | ReturnReversePayload;
export interface ReturnList {
  items: ReturnReceipt[];
  pagination: ReportPagination;
}
export type ReturnListQuery = LedgerQuery;
export interface ReturnLineDraft {
  quantity: string;
  disposition: ReturnDisposition;
  locationId: string;
}
