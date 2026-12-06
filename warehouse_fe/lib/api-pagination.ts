import { DEFAULT_PAGINATION } from '@/constants/app';

export function normalizePaginationParams(params?: Record<string, unknown>) {
  if (!params) return params;
  const normalized = { ...params };
  for (const key of ['pageSize', 'limit']) {
    if (normalized[key] === undefined) continue;
    const size = Number(normalized[key]);
    normalized[key] = Number.isFinite(size)
      ? Math.min(DEFAULT_PAGINATION.MAX_PAGE_SIZE, Math.max(1, Math.floor(size)))
      : DEFAULT_PAGINATION.PAGE_SIZE;
  }
  return normalized;
}
