import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type { AssignmentDetails, DocumentType } from '../types/assignment.types';
const path = (id: number) => `/operations/assignments/${id}`;
export const assignmentService = {
  async detail(documentType: DocumentType, id: number, warehouseId: number) {
    return (
      await apiClient.get<ApiResponse<AssignmentDetails>>(path(id), { documentType, warehouseId })
    ).data;
  },
  async assign(documentType: DocumentType, id: number, warehouseId: number, assignedTo: number) {
    return apiClient.post(path(id), { documentType, warehouseId, assignedTo });
  },
  async review(documentType: DocumentType, id: number, warehouseId: number, approve: boolean) {
    return apiClient.post(`${path(id)}/review`, { documentType, warehouseId, approve });
  },
};
