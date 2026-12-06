import type { ValueOf } from './types';
export const RETURN_DISPOSITION = {
  RESTOCK: 'RESTOCK',
  DAMAGED: 'DAMAGED',
  QC_PENDING: 'QC_PENDING',
} as const;
export type ReturnDisposition = ValueOf<typeof RETURN_DISPOSITION>;
export const RETURN_STATUS = {
  RECEIVED: 'RECEIVED',
  QC_PENDING: 'QC_PENDING',
  REVERSED: 'REVERSED',
} as const;
export type ReturnStatus = ValueOf<typeof RETURN_STATUS>;
export const RETURN_EVENT = {
  RECEIVE: 'RECEIVE',
  QC: 'QC',
  REVERSE: 'REVERSE',
  DESTROY: 'DESTROY',
} as const;
export type ReturnEventKind = ValueOf<typeof RETURN_EVENT>;
export const RETURN_MOVEMENT = {
  RECEIVE: 'RETURN_IN',
  QC_OUT: 'RETURN_QC_OUT',
  QC_IN: 'RETURN_QC_IN',
  DESTROY: 'RETURN_DESTROY_OUT',
  REVERSE: 'RETURN_REVERSE_OUT',
} as const;
export const COUNT_STATUS = {
  IN_PROGRESS: 'IN_PROGRESS',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  COMPLETED: 'COMPLETED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;
export type CountStatus = ValueOf<typeof COUNT_STATUS>;
export const ADJUSTMENT_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type AdjustmentStatus = ValueOf<typeof ADJUSTMENT_STATUS>;
export const EXPIRY_RISK = {
  ALL: 'ALL',
  EXPIRING_3_DAYS: 'EXPIRING_3_DAYS',
  EXPIRING_7_DAYS: 'EXPIRING_7_DAYS',
  EXPIRED: 'EXPIRED',
  SAFE: 'SAFE',
} as const;
export type ExpiryRisk = ValueOf<typeof EXPIRY_RISK>;
