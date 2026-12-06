import { MOVEMENT_ENDPOINTS as E } from '@/constants';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type {
  WorkflowKind,
  MovementDocument,
  MovementDocumentInput,
  MovementList,
  PendingStock,
} from '../types/warehouse-workflow.types';
export const movementDocumentService = {
  async list(
    kind: WorkflowKind,
    query: {
      warehouseId?: number;
      page: number;
      pageSize: number;
      search?: string;
      status?: string;
    }
  ) {
    return (await apiClient.get<ApiResponse<MovementList>>(E[kind].LIST, query)).data;
  },
  async detail(kind: WorkflowKind, id: number, warehouseId: number) {
    return (await apiClient.get<ApiResponse<MovementDocument>>(E[kind].DETAIL(id), { warehouseId }))
      .data;
  },
  async create(kind: WorkflowKind, body: MovementDocumentInput) {
    return (await apiClient.post<ApiResponse<MovementDocument>>(E[kind].LIST, body)).data;
  },
  async edit(kind: WorkflowKind, id: number, body: MovementDocumentInput) {
    return (await apiClient.patch<ApiResponse<MovementDocument>>(E[kind].DETAIL(id), body)).data;
  },
  async action(
    kind: WorkflowKind,
    id: number,
    action: 'start' | 'cancel' | 'confirm',
    warehouseId: number
  ) {
    return (
      await apiClient.post<ApiResponse<MovementDocument>>(
        `${E[kind].ACTION(id, action)}?warehouseId=${warehouseId}`,
        {}
      )
    ).data;
  },
  async pending(warehouseId: number, receiptId?: number) {
    return (
      await apiClient.get<ApiResponse<PendingStock[]>>(E.PENDING, {
        warehouseId,
        ...(receiptId ? { receiptId } : {}),
      })
    ).data;
  },
};
