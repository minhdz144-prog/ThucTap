import { inventoryBalanceContract, inventoryDetailContract } from '../utils/inventory-contract';
import { INVENTORY_ENDPOINT, INVENTORY_DETAIL_ENDPOINT, DEFAULT_PAGINATION } from '@/constants';

import type {
  AvailableInventoryLot,
  InventoryBalance,
  InventoryDetail,
  InventoryListResponse,
  InventoryFilters,
  InventorySummary,
} from '@/features/inventory/types/inventory.types';
import { apiClient, type ApiReadScope } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';

const PAGE_SIZE = DEFAULT_PAGINATION.MAX_PAGE_SIZE;

async function getAllPages(params: Record<string, number>): Promise<InventoryBalance[]> {
  const firstPage = await apiClient.get<ApiResponse<InventoryListResponse>>(INVENTORY_ENDPOINT, {
    ...params,
    pageSize: PAGE_SIZE,
    page: 1,
  });
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, firstPage.data.pagination.totalPages - 1) }, (_, index) =>
      apiClient.get<ApiResponse<InventoryListResponse>>(INVENTORY_ENDPOINT, {
        ...params,
        pageSize: PAGE_SIZE,
        page: index + 2,
      })
    )
  );
  return [firstPage, ...remainingPages].flatMap((response) =>
    response.data.items.map(inventoryBalanceContract)
  );
}

export const inventoryService = {
  async atSource(warehouseId: number, skuId: number, locationId: number) {
    return getAllPages({ warehouseId, skuId, locationId });
  },
  async list(
    filters: InventoryFilters,
    scope: ApiReadScope,
    signal?: AbortSignal
  ): Promise<InventoryListResponse> {
    const data = (
      await apiClient.read<ApiResponse<InventoryListResponse>>(
        INVENTORY_ENDPOINT,
        { ...filters, warehouseId: scope.warehouseId ?? undefined },
        scope,
        signal
      )
    ).data;
    return { ...data, items: data.items.map(inventoryBalanceContract) };
  },
  async summary(
    filters: Partial<InventoryFilters>,
    scope: ApiReadScope,
    signal?: AbortSignal
  ): Promise<InventorySummary> {
    return (
      await apiClient.read<ApiResponse<InventorySummary>>(
        `${INVENTORY_ENDPOINT}/summary`,
        {
          ...filters,
          page: undefined,
          pageSize: undefined,
          sort: undefined,
          warehouseId: scope.warehouseId ?? undefined,
        },
        scope,
        signal
      )
    ).data;
  },
  async get(id: string) {
    return inventoryDetailContract(
      (await apiClient.get<ApiResponse<InventoryDetail>>(INVENTORY_DETAIL_ENDPOINT(id))).data
    );
  },
  async getAll(warehouseId: number | null): Promise<InventoryBalance[]> {
    return getAllPages(warehouseId ? { warehouseId } : {});
  },
  async getAvailableLots(
    warehouseId: number,
    skuId: number,
    locationId: number
  ): Promise<AvailableInventoryLot[]> {
    const balances = await getAllPages({ warehouseId, skuId, locationId });
    return balances.flatMap((balance) => {
      if (balance.isBlocked || !balance.lot || !balance.lotId || Number(balance.qtyAvailable) <= 0)
        return [];
      return [
        {
          inventoryId: String(balance.id),
          lotId: String(balance.lotId),
          lotNo: balance.lot.lotNo,
          expiryDate: balance.lot.expiryDate,
          qtyAvailable: balance.qtyAvailable,
        },
      ];
    });
  },
};
