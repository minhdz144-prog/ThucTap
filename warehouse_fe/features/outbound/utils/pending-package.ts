import { readPendingDocument } from '@/features/warehouse-workflows/hooks/use-document-action';
import { pendingPackageSchema, type PendingPackage } from '../schemas/pending-package.schema';

export const pendingPackageKey = (userId: string, warehouseId: number, orderNo: string) =>
  `wms:pending:${userId}:${warehouseId}:package:${orderNo}`;
export function readPendingPackage(key: string, warehouseId: number, orderNo: string) {
  return readPendingDocument(key, (value) => {
    const parsed = pendingPackageSchema.parse(value);
    if (parsed.warehouseId !== warehouseId || parsed.orderNo !== orderNo)
      throw new Error('Kiện chờ xử lý không thuộc đơn/kho.');
    return parsed;
  });
}
export function savePendingPackage(key: string, snapshot?: PendingPackage) {
  try {
    if (snapshot)
      window.sessionStorage?.setItem(key, JSON.stringify(pendingPackageSchema.parse(snapshot)));
    else window.sessionStorage?.removeItem(key);
  } catch {
    /* In-memory uncertainty still blocks another package request. */
  }
}
