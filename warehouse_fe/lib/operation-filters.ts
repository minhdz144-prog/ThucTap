import { DEFAULT_PAGINATION } from '@/constants';
export interface OperationFilters {
  onlyMine?: boolean;
  overdue?: boolean;
  activeOnly?: boolean;
  search?: string;
  status?: string;
  page: number;
  pageSize: number;
}
export function parseOperationFilters(
  params: URLSearchParams,
  statuses: readonly string[]
): OperationFilters {
  const page = params.get('page') ?? '';
  const size = params.get('pageSize') ?? '';
  const status = params.get('status') ?? '';
  return {
    ...(params.get('onlyMine') === 'true' ? { onlyMine: true } : {}),
    ...(params.get('overdue') === 'true' ? { overdue: true } : {}),
    ...(params.get('activeOnly') === 'true' ? { activeOnly: true } : {}),
    search: params.get('search')?.trim().slice(0, 100) || undefined,
    status: statuses.includes(status) ? status : undefined,
    page:
      /^\d+$/.test(page) &&
      Number.isSafeInteger(Number(page)) &&
      Number(page) > 0 &&
      Number(page) <= DEFAULT_PAGINATION.MAX_PAGE
        ? Number(page)
        : 1,
    pageSize:
      /^\d+$/.test(size) && Number(size) >= 1 && Number(size) <= DEFAULT_PAGINATION.MAX_PAGE_SIZE
        ? Number(size)
        : DEFAULT_PAGINATION.PAGE_SIZE,
  };
}
export function operationFilterUrl(source: URLSearchParams, filters: OperationFilters) {
  const next = new URLSearchParams(source);
  for (const key of [
    'search',
    'status',
    'page',
    'pageSize',
    'onlyMine',
    'overdue',
    'activeOnly',
  ] as const) {
    const value = filters[key];
    if (
      value === undefined ||
      value === '' ||
      (key === 'page' && value === 1) ||
      (key === 'pageSize' && value === DEFAULT_PAGINATION.PAGE_SIZE)
    )
      next.delete(key);
    else next.set(key, String(value));
  }
  return next.toString();
}
