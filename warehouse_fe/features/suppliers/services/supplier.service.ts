import { SUPPLIERS_ENDPOINTS as ENDPOINTS } from '@/constants';

import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';

import type {
  CreateSupplierPayload,
  SkuSupplier,
  SkuSupplierPayload,
  Supplier,
  UpdateSkuSupplierPayload,
  UpdateSupplierPayload,
} from '@/features/suppliers/types/supplier.types';

export const supplierService = {
  async getSuppliers(keyword?: string): Promise<Supplier[]> {
    const response = await apiClient.get<ApiResponse<Supplier[]>>(ENDPOINTS.SUPPLIERS, {
      keyword: keyword || undefined,
    });
    return response.data;
  },
  async getSupplier(id: number): Promise<Supplier> {
    const response = await apiClient.get<ApiResponse<Supplier>>(ENDPOINTS.SUPPLIER(id));
    return response.data;
  },
  async createSupplier(payload: CreateSupplierPayload): Promise<Supplier> {
    const response = await apiClient.post<ApiResponse<Supplier>>(ENDPOINTS.SUPPLIERS, payload);
    return response.data;
  },
  async updateSupplier(id: number, payload: UpdateSupplierPayload): Promise<Supplier> {
    const response = await apiClient.put<ApiResponse<Supplier>>(ENDPOINTS.SUPPLIER(id), payload);
    return response.data;
  },
  async deactivateSupplier(id: number): Promise<Supplier> {
    const response = await apiClient.delete<ApiResponse<Supplier>>(ENDPOINTS.SUPPLIER(id));
    return response.data;
  },
  async getSkuSuppliers(params?: {
    skuId?: number;
    supplierId?: number;
    includeInactive?: boolean;
  }): Promise<SkuSupplier[]> {
    const response = await apiClient.get<ApiResponse<SkuSupplier[]>>(
      ENDPOINTS.SKU_SUPPLIERS,
      params
    );
    return response.data;
  },
  async getSkuSupplier(id: number): Promise<SkuSupplier> {
    const response = await apiClient.get<ApiResponse<SkuSupplier>>(ENDPOINTS.SKU_SUPPLIER(id));
    return response.data;
  },
  async linkSku(payload: SkuSupplierPayload): Promise<SkuSupplier> {
    const response = await apiClient.post<ApiResponse<SkuSupplier>>(
      ENDPOINTS.SKU_SUPPLIERS,
      payload
    );
    return response.data;
  },
  async updateSkuSupplier(id: number, payload: UpdateSkuSupplierPayload): Promise<SkuSupplier> {
    const response = await apiClient.put<ApiResponse<SkuSupplier>>(
      ENDPOINTS.SKU_SUPPLIER(id),
      payload
    );
    return response.data;
  },
  async deactivateSkuSupplier(id: number): Promise<SkuSupplier> {
    const response = await apiClient.delete<ApiResponse<SkuSupplier>>(ENDPOINTS.SKU_SUPPLIER(id));
    return response.data;
  },
};
