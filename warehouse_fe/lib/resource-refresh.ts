// Successful writes notify mounted reads that do not use a QueryObserver.
// Refresh broadly within the same identity: user/role and master-data changes
// can alter warehouse options even when their write endpoint has no warehouse.
export const RESOURCE_REFRESH_INTERVAL = 30_000;
const listeners = new Set<(userId: string | null) => void>();
export function notifyResourceWrite(userId: string | null) {
  listeners.forEach((listener) => listener(userId));
}
export function subscribeResourceWrites(listener: (userId: string | null) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
