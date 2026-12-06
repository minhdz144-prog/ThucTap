import { INBOUND_ENDPOINTS, MASTER_DATA_ENDPOINTS, WORKFLOWS_ENDPOINTS } from '@/constants';
const readOnlyPosts = new Set([
  MASTER_DATA_ENDPOINTS.CONVERT,
  `${MASTER_DATA_ENDPOINTS.CONVERT}-exact`,
  INBOUND_ENDPOINTS.VALIDATE_LOT,
  INBOUND_ENDPOINTS.OPENING_PREVIEW,
  WORKFLOWS_ENDPOINTS.SUGGEST_PUTAWAY,
]);
// HTTP POST also serves calculations/previews. Those do not create records.
export function apiRequestChangesRecords(method: string | undefined, url: string | undefined) {
  const path = new URL(url ?? '/', 'http://localhost').pathname.replace(/^\/api(?=\/)/, '');
  return (
    !['get', 'head', 'options'].includes((method ?? '').toLowerCase()) &&
    !((method ?? '').toLowerCase() === 'post' && readOnlyPosts.has(path))
  );
}
