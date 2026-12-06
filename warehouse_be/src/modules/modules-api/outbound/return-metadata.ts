import {
  HASH_ALGORITHM,
  HASH_ENCODING,
  RETURN_EVENTS,
  RETURN_METADATA,
  ReturnDisposition,
  ReturnEvent,
} from '../../../common/constant';

import { createHash } from 'crypto';

export interface ReturnMetadata {
  kind: typeof RETURN_METADATA.KIND;
  version: typeof RETURN_METADATA.VERSION;
  event: ReturnEvent;
  originalOrderNo: string;
  fingerprint: string;
  disposition?: ReturnDisposition;
  reason?: string;
  note?: string;
  operationNo?: string;
  receiptEntryId?: string;
  stockEntryId?: string;
}
export const fingerprint = (value: unknown) =>
  createHash(HASH_ALGORITHM)
    .update(JSON.stringify(value))
    .digest(HASH_ENCODING);
export const returnEntryKey = (...parts: (string | number | bigint)[]) =>
  `RET:${fingerprint(parts.map(String))}`;
export function parseReturnMetadata(
  note: string | null,
): ReturnMetadata | null {
  try {
    const data: unknown = JSON.parse(note ?? 'null');
    if (!data || typeof data !== 'object') return null;
    const value = data as Partial<ReturnMetadata>;
    if (
      value.kind !== RETURN_METADATA.KIND ||
      value.version !== RETURN_METADATA.VERSION ||
      !RETURN_EVENTS.includes(value.event ?? '') ||
      typeof value.originalOrderNo !== 'string' ||
      typeof value.fingerprint !== 'string'
    )
      return null;
    return value as ReturnMetadata;
  } catch {
    return null;
  }
}
