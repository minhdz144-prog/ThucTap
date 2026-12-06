import { apiClient, captureApiScope } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type { InventoryListResponse } from '@/features/inventory/types/inventory.types';
import { inventoryBalanceContract } from '@/features/inventory/utils/inventory-contract';
import { identifierText } from '@/lib/numeric-contract';
export type { LocationStockSummary } from '../types/location-stock.types';
import type { LocationStockSummary } from '../types/location-stock.types';
export const locationStockService = {
  async summary(warehouseId: number | string, signal?: AbortSignal) {
    const url = '/inventory/location-summary',
      params = { warehouseId: identifierText(warehouseId) };
    return (
      await apiClient.read<ApiResponse<{ items: LocationStockSummary[] }>>(
        url,
        params,
        captureApiScope(url, params),
        signal
      )
    ).data;
  },
  async items(
    warehouseId: number | string,
    locationId: number | string,
    page: number,
    pageSize: number,
    signal?: AbortSignal
  ) {
    const params = {
      warehouseId: identifierText(warehouseId),
      locationId: identifierText(locationId),
      page,
      pageSize,
    };
    const data = (
      await apiClient.read<ApiResponse<InventoryListResponse>>(
        '/inventory',
        params,
        captureApiScope('/inventory', params),
        signal
      )
    ).data;
    return { ...data, items: data.items.map(inventoryBalanceContract) };
  },
};
