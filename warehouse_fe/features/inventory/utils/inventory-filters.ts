import { DEFAULT_PAGINATION } from '@/constants';
import type { InventoryFilters } from '../types/inventory.types';
import { identifierText } from '@/lib/numeric-contract';

export function parseInventoryFilters(params: URLSearchParams): InventoryFilters {
  const positive = (name: string, fallback: number, max = Number.MAX_SAFE_INTEGER) => {
    const raw = params.get(name) ?? '';
    const value = /^\d+$/.test(raw) ? Number(raw) : NaN;
    return Number.isSafeInteger(value) && value > 0 ? Math.min(value, max) : fallback;
  };
  const expiry = params.get('expiry');
  const stock = params.get('stock');
  const sort = params.get('sort');
  const id = (key: string) => {
    try {
      const value = params.get(key);
      return value ? identifierText(value) : undefined;
    } catch {
      return undefined;
    }
  };
  return {
    locationId: id('locationId'),
    skuId: id('skuId'),
    search: params.get('search')?.slice(0, 200) || undefined,
    expiry:
      expiry === 'valid' || expiry === 'near' || expiry === 'expired' || expiry === 'untracked'
        ? expiry
        : undefined,
    stock: stock === 'normal' || stock === 'low' || stock === 'empty' ? stock : undefined,
    category: params.get('category')?.slice(0, 200) || undefined,
    sort: sort === 'sku' || sort === 'expiry' ? sort : 'updated',
    page: positive('page', DEFAULT_PAGINATION.PAGE, DEFAULT_PAGINATION.MAX_PAGE),
    pageSize: positive('pageSize', DEFAULT_PAGINATION.PAGE_SIZE, DEFAULT_PAGINATION.MAX_PAGE_SIZE),
  };
}

export function inventoryFilterUrl(params: URLSearchParams, filters: InventoryFilters): string {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(filters)) {
    if (
      value === undefined ||
      value === '' ||
      (key === 'page' && value === 1) ||
      (key === 'pageSize' && value === DEFAULT_PAGINATION.PAGE_SIZE) ||
      (key === 'sort' && value === 'updated')
    )
      next.delete(key);
    else next.set(key, String(value));
  }
  return next.toString();
}

/** Summary and its cache key share every data filter, independent of list paging/order. */
export function inventorySummaryCriteria(filters: InventoryFilters): Partial<InventoryFilters> {
  return Object.fromEntries(
    Object.entries(filters).filter(([key]) => !['page', 'pageSize', 'sort'].includes(key))
  );
}
