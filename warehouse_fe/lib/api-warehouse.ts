import { WAREHOUSE_SCOPE } from '@/constants';

export const GLOBAL_API_SCOPE = 'global';

export function isGlobalMasterDataRequest(url: string): boolean {
  const pathname = new URL(url, 'http://localhost').pathname.replace(/^\/api(?=\/)/, '');
  // Locations and the mixed scanner endpoint keep their existing warehouse behavior.
  return /^\/master-data\/(categories|uoms|skus|barcodes|barcode-targets)(\/|$)/.test(pathname);
}

interface WarehouseRequest {
  url?: string;
  params?: Record<string, unknown>;
  data?: unknown;
}

interface WarehouseSession {
  workingWarehouseKey: string | null;
  user: { assignments: Array<{ warehouseId: string | null }> } | null;
}

export function getRequestWarehouseId(
  request: WarehouseRequest,
  session: WarehouseSession
): string | null {
  if (isGlobalMasterDataRequest(request.url ?? '/')) return null;
  // An explicit resource/form warehouse must remain stable even after the header changes.
  const body =
    typeof request.data === 'string'
      ? (() => {
          try {
            return JSON.parse(request.data) as unknown;
          } catch {
            return null;
          }
        })()
      : request.data;
  const bodyId =
    body && typeof body === 'object' && 'warehouseId' in body ? body.warehouseId : null;
  const queryId = new URL(request.url ?? '/', 'http://localhost').searchParams.get('warehouseId');
  const explicit = request.params?.warehouseId ?? queryId ?? bodyId;
  if (explicit != null) return String(explicit);
  const key = session.workingWarehouseKey;
  const globalAssignment = session.user?.assignments.some((a) => a.warehouseId === null);
  if (key?.startsWith(WAREHOUSE_SCOPE.PREFIX)) {
    const selected = key.slice(WAREHOUSE_SCOPE.PREFIX.length);
    if (globalAssignment || session.user?.assignments.some((a) => a.warehouseId === selected))
      return selected;
  }
  if (
    key === WAREHOUSE_SCOPE.ALL &&
    /^\/(?:api\/)?(?:reports(?:\/|$)|inventory(?:\/summary|\/\d+)?$|inbound\/receipts(?:\/list)?$|cycle-counts$|inbound\/putaway\/tasks$|transfer\/requests$|outbound\/orders$|outbound\/picking-tasks$|master-data\/locations$)/.test(
      new URL(request.url ?? '/', 'http://localhost').pathname
    )
  )
    return null;
  if (globalAssignment) return null;
  return session.user?.assignments.find((a) => a.warehouseId !== null)?.warehouseId ?? null;
}
