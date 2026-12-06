import { RETURNS_ENDPOINTS as E } from '@/constants';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type {
  ReceiveReturnPayload,
  ReturnQuota,
  ReturnReceipt,
  ReturnList,
  ReturnListQuery,
  ReturnAction,
  ReturnActionPayload,
} from '../types/return.types';
export const returnService = {
  async list(query: ReturnListQuery) {
    return (
      await apiClient.get<ApiResponse<ReturnList>>(E.LIST, { ...query, transactionType: 'RETURN' })
    ).data;
  },
  async detail(no: string, warehouseId: number) {
    return (await apiClient.get<ApiResponse<ReturnReceipt>>(E.DETAIL(no), { warehouseId })).data;
  },
  async quota(id: number, warehouseId: number) {
    return (await apiClient.get<ApiResponse<ReturnQuota>>(E.QUOTA(id), { warehouseId })).data;
  },
  async receive(payload: ReceiveReturnPayload) {
    return (await apiClient.post<ApiResponse<ReturnReceipt>>(E.RECEIVE, payload)).data;
  },
  async action(no: string, action: ReturnAction, payload: ReturnActionPayload) {
    return (await apiClient.post<ApiResponse<ReturnReceipt>>(E.ACTION(no, action), payload)).data;
  },
};
