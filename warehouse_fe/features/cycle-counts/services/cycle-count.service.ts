import { CYCLE_COUNT_ENDPOINTS as E } from '@/constants';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type {
  CycleCount,
  CycleCountList,
  CycleCountQuery,
  StartCountPayload,
  SubmitCountPayload,
} from '../types/cycle-count.types';
export const cycleCountService = {
  async list(query: CycleCountQuery) {
    return (await apiClient.get<ApiResponse<CycleCountList>>(E.LIST, { ...query })).data;
  },
  async detail(id: string, warehouseId: string) {
    return (await apiClient.get<ApiResponse<CycleCount>>(E.DETAIL(id), { warehouseId })).data;
  },
  async start(body: StartCountPayload) {
    return (await apiClient.post<ApiResponse<CycleCount>>(E.LIST, body)).data;
  },
  async submit(id: string, body: SubmitCountPayload) {
    return (await apiClient.post<ApiResponse<CycleCount>>(E.ACTION(id, 'submit'), body)).data;
  },
  async action(id: string, action: 'approve' | 'reject' | 'cancel', warehouseId: string) {
    return (
      await apiClient.post<ApiResponse<CycleCount>>(
        action === 'cancel'
          ? E.ACTION(id, action)
          : `${E.ACTION(id, action)}?warehouseId=${encodeURIComponent(warehouseId)}`,
        action === 'cancel' ? { warehouseId } : {}
      )
    ).data;
  },
};
