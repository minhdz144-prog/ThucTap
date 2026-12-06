import { MASTER_DATA_ENDPOINTS as ENDPOINTS } from '@/constants';

import { identifierText, positiveQuantityText } from '@/lib/numeric-contract';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';

import type {
  BarcodePayload,
  BarcodeTarget,
  Category,
  CategoryPayload,
  Sku,
  SkuBarcode,
  SkuPayload,
  Uom,
  UomPayload,
} from '@/features/master-data/types/master-data.types';

export const masterDataService = {
  async convertExact(body: {
    skuId: string | number;
    fromUomId: string | number;
    toUomId?: string | number;
    quantity: string | number;
  }) {
    return (
      await apiClient.post<
        ApiResponse<{
          skuId: string;
          fromUomId: string;
          toUomId: string;
          originalQuantity: string;
          convertedQuantity: string;
          factor: string;
          fromUomCode: string;
          toUomCode: string;
          isBaseUom: boolean;
        }>
      >(`${ENDPOINTS.CONVERT}-exact`, {
        ...body,
        skuId: identifierText(body.skuId),
        fromUomId: identifierText(body.fromUomId),
        toUomId: body.toUomId == null ? undefined : identifierText(body.toUomId),
        quantity: positiveQuantityText(body.quantity),
      })
    ).data;
  },
  async lookup(code: string) {
    return (
      await apiClient.get<
        ApiResponse<{
          type: string;
          code: string;
          sku?: { id: number; skuCode: string; name: string };
          uomInfo?: { code: string; name: string };
          locationInfo?: {
            warehouseId: number;
            warehouseName: string;
            code: string;
            fullPath: string | null;
          };
        }>
      >(ENDPOINTS.LOOKUP(code))
    ).data;
  },
  async convert(body: { skuId: number; fromUomId: number; toUomId?: number; quantity: number }) {
    return (
      await apiClient.post<
        ApiResponse<{
          convertedQuantity: number;
          factor: number;
          fromUomCode: string;
          toUomCode: string;
          isBaseUom: boolean;
        }>
      >(ENDPOINTS.CONVERT, body)
    ).data;
  },
  async getSku(id: number) {
    return (await apiClient.get<ApiResponse<Sku>>(ENDPOINTS.SKU(id))).data;
  },
  async getCategory(id: number) {
    return (await apiClient.get<ApiResponse<Category>>(ENDPOINTS.CATEGORY(id))).data;
  },
  async getUom(id: number) {
    return (await apiClient.get<ApiResponse<Uom>>(ENDPOINTS.UOM(id))).data;
  },
  async getSkus(params?: { keyword?: string; categoryId?: number }): Promise<Sku[]> {
    const response = await apiClient.get<ApiResponse<Sku[]>>(ENDPOINTS.SKUS, params);
    return response.data;
  },
  async getCategories(): Promise<Category[]> {
    const response = await apiClient.get<ApiResponse<Category[]>>(ENDPOINTS.CATEGORIES);
    return response.data;
  },
  async getUoms(): Promise<Uom[]> {
    const response = await apiClient.get<ApiResponse<Uom[]>>(ENDPOINTS.UOMS);
    return response.data;
  },
  async createCategory(payload: CategoryPayload): Promise<Category> {
    const response = await apiClient.post<ApiResponse<Category>>(ENDPOINTS.CATEGORIES, payload);
    return response.data;
  },
  async updateCategory(id: number, payload: Omit<CategoryPayload, 'code'>): Promise<Category> {
    const response = await apiClient.put<ApiResponse<Category>>(ENDPOINTS.CATEGORY(id), payload);
    return response.data;
  },
  async deactivateCategory(id: number): Promise<Category> {
    const response = await apiClient.delete<ApiResponse<Category>>(ENDPOINTS.CATEGORY(id));
    return response.data;
  },
  async createUom(payload: UomPayload): Promise<Uom> {
    const response = await apiClient.post<ApiResponse<Uom>>(ENDPOINTS.UOMS, payload);
    return response.data;
  },
  async updateUom(id: number, payload: Omit<UomPayload, 'code'>): Promise<Uom> {
    const response = await apiClient.put<ApiResponse<Uom>>(ENDPOINTS.UOM(id), payload);
    return response.data;
  },
  async deactivateUom(id: number): Promise<Uom> {
    const response = await apiClient.delete<ApiResponse<Uom>>(ENDPOINTS.UOM(id));
    return response.data;
  },
  async createSku(payload: SkuPayload): Promise<Sku> {
    const response = await apiClient.post<ApiResponse<Sku>>(ENDPOINTS.SKUS, payload);
    return response.data;
  },
  async updateSku(id: number, payload: Partial<SkuPayload>): Promise<Sku> {
    const response = await apiClient.put<ApiResponse<Sku>>(ENDPOINTS.SKU(id), payload);
    return response.data;
  },
  async createBarcode(payload: BarcodePayload): Promise<SkuBarcode> {
    const response = await apiClient.post<ApiResponse<SkuBarcode>>(ENDPOINTS.BARCODES, payload);
    return response.data;
  },
  async getBarcodeTargets(): Promise<BarcodeTarget[]> {
    const response = await apiClient.get<ApiResponse<BarcodeTarget[]>>(ENDPOINTS.BARCODE_TARGETS);
    return response.data;
  },
};
