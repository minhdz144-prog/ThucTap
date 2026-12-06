import { STOCK_ADJUSTMENT_ENDPOINTS } from '@/constants';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type { StockAdjustment, StockAdjustmentReviewAction } from '../types/stock-adjustment.types';
import { decimalText, identifierText } from '@/lib/numeric-contract';
export const stockAdjustmentService = {
  async list(warehouseId: number | string) {
    return (
      await apiClient.get<ApiResponse<StockAdjustment[]>>(STOCK_ADJUSTMENT_ENDPOINTS.LIST, {
        warehouseId: identifierText(warehouseId),
      })
    ).data;
  },
  async request(payload: {
    warehouseId: number | string;
    inventoryId: number | string;
    countedQuantity: number | string;
    reason: string;
  }) {
    return (
      await apiClient.post<ApiResponse<StockAdjustment>>(STOCK_ADJUSTMENT_ENDPOINTS.LIST, {
        ...payload,
        warehouseId: identifierText(payload.warehouseId),
        inventoryId: identifierText(payload.inventoryId),
        countedQuantity: decimalText(payload.countedQuantity),
      })
    ).data;
  },
  async review(id: string, warehouseId: number | string, action: StockAdjustmentReviewAction) {
    return (
      await apiClient.post<ApiResponse<StockAdjustment>>(
        STOCK_ADJUSTMENT_ENDPOINTS.REVIEW(identifierText(id), action),
        { warehouseId: identifierText(warehouseId) }
      )
    ).data;
  },
};
