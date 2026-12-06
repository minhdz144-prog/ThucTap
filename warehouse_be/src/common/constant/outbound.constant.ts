import { LOCATION_PURPOSE } from './warehouse.constant';

export enum ShortageAction {
  SHORT_SHIP = 'SHORT_SHIP',
  SUBSTITUTION = 'SUBSTITUTION',
  BACKORDER = 'BACKORDER',
}

export enum ReturnDisposition {
  RESTOCK = 'RESTOCK',
  DAMAGED = 'DAMAGED',
  QC_PENDING = 'QC_PENDING',
}

export const RETURN_LOCATION_PURPOSE = {
  [ReturnDisposition.RESTOCK]: LOCATION_PURPOSE.STORAGE,
  [ReturnDisposition.DAMAGED]: LOCATION_PURPOSE.DAMAGED,
  [ReturnDisposition.QC_PENDING]: LOCATION_PURPOSE.QC,
} as const;
export const RETURN_EVENT = {
  RECEIVE: 'RECEIVE',
  QC: 'QC',
  REVERSE: 'REVERSE',
  DESTROY: 'DESTROY',
} as const;
export const RETURN_METADATA = { KIND: 'WMS_RETURN', VERSION: 1 } as const;
export const RETURN_EVENTS: readonly string[] = Object.values(RETURN_EVENT);
// Stable prefix used to distinguish linked return entries from legacy ledger rows.
export const RETURN_METADATA_PREFIX = `{"kind":"${RETURN_METADATA.KIND}","version":${RETURN_METADATA.VERSION},`;
export type ReturnEvent = (typeof RETURN_EVENT)[keyof typeof RETURN_EVENT];
