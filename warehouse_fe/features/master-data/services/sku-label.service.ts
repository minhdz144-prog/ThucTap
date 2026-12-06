import { MASTER_DATA_ENDPOINTS } from '@/constants';
import { apiClient, captureApiScope } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';

export type { SkuLabel } from '../types/sku-label.types';
import type { SkuLabel } from '../types/sku-label.types';

export const skuLabelService = {
  async get(skuId: string, uomId: string, signal?: AbortSignal) {
    const url = MASTER_DATA_ENDPOINTS.SKU_LABEL(skuId, uomId);
    return (
      await apiClient.read<ApiResponse<SkuLabel>>(url, undefined, captureApiScope(url), signal)
    ).data;
  },
};
