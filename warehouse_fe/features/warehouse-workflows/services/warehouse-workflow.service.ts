import { WORKFLOWS_ENDPOINTS as ENDPOINTS } from '@/constants';

import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';

import type {
  StockMovementPayload,
  PutawaySuggestions,
} from '@/features/warehouse-workflows/types/warehouse-workflow.types';

export const warehouseWorkflowService = {
  async suggestPutaway(payload: Pick<StockMovementPayload, 'warehouseId' | 'skuId' | 'quantity'>) {
    const response = await apiClient.post<ApiResponse<PutawaySuggestions>>(
      ENDPOINTS.SUGGEST_PUTAWAY,
      payload
    );
    return response.data;
  },
  async confirmPutaway(payload: StockMovementPayload) {
    return apiClient.post<ApiResponse<unknown>>(ENDPOINTS.CONFIRM_PUTAWAY, payload);
  },
  async createTransfer(payload: StockMovementPayload) {
    const request = {
      warehouseId: payload.warehouseId,
      fromLocationId: payload.fromLocationId,
      toLocationId: payload.toLocationId,
      skuId: payload.skuId,
      ...(payload.lotId ? { lotId: payload.lotId } : {}),
      lotNo: payload.lotNo,
      quantity: payload.quantity,
      transferNo: payload.transferNo,
      note: payload.note,
    };
    return apiClient.post<ApiResponse<unknown>>(ENDPOINTS.CREATE_TRANSFER, request);
  },
};
