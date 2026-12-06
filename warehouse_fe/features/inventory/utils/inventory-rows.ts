import { LOCALE } from '@/constants';
import { formatDecimalText } from '@/lib/numeric-contract';
import type { InventoryBalance } from '../types/inventory.types';
import type { InventoryRow } from '../types/inventory-row.types';
import { getInventoryExpiryStatus } from './inventory-expiry';
import { getInventoryStockStatus } from './inventory-status';

const dateFormatter = new Intl.DateTimeFormat(LOCALE.VI);

const parseApiDate = (value: string): Date => new Date(`${value.slice(0, 10)}T00:00:00`);

const formatQuantity = (value: number | string): string => formatDecimalText(value, LOCALE.VI);

export const toInventoryRows = (balances: InventoryBalance[]): InventoryRow[] => {
  return balances.map((balance) => {
    const skuId = String(balance.skuId);
    const locationId = String(balance.locationId);
    const sku = balance.sku;
    const location = balance.location;

    return {
      id: String(balance.id),
      code: sku?.skuCode ?? `SKU #${skuId}`,
      product: sku?.name ?? `SKU #${skuId}`,
      category: sku?.category?.name ?? 'Chưa phân loại',
      batch: balance.lot?.lotNo ?? 'Không theo lô',
      location: location?.fullPath ?? location?.code ?? `Vị trí #${locationId}`,
      total: formatQuantity(balance.qtyOnHand),
      available: formatQuantity(balance.qtyAvailable),
      reserved: formatQuantity(balance.qtyReserved),
      expiryDate: balance.lot?.expiryDate
        ? dateFormatter.format(parseApiDate(balance.lot.expiryDate))
        : '—',
      expiryStatus: getInventoryExpiryStatus(balance.lot?.expiryDate ?? null),
      status: getInventoryStockStatus(balance),
    };
  });
};
