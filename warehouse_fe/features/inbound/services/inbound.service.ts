import { INBOUND_ENDPOINTS as ENDPOINTS } from '@/constants';

import type { OperationFilters } from '@/lib/operation-filters';
import { apiClient, type ApiReadScope } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';

import type {
  CreateReceiptPayload,
  ConfirmReceiptPayload,
  ReceiptActionResult,
  InboundChoice,
  OpeningStockImportResult,
  OpeningStockItem,
  OpeningStockPreview,
  Receipt,
  ReceiptOption,
  ReceiptList,
} from '@/features/inbound/types/inbound.types';

export const inboundService = {
  async listPage(filters: OperationFilters, scope: ApiReadScope, signal?: AbortSignal) {
    return (
      await apiClient.read<ApiResponse<ReceiptList>>(
        ENDPOINTS.RECEIPT_LIST,
        { ...filters, warehouseId: scope.warehouseId ?? undefined },
        scope,
        signal
      )
    ).data;
  },
  async validateLot(body: {
    skuId: number;
    lotNo?: string;
    manufacturedAt?: string;
    expiryDate?: string;
  }) {
    return (
      await apiClient.post<
        ApiResponse<{ isValid: boolean; remainingShelfLifeDays: number | null }>
      >(ENDPOINTS.VALIDATE_LOT, body)
    ).data;
  },
  async listReceipts(warehouseId: number): Promise<Receipt[]> {
    const response = await apiClient.get<ApiResponse<Receipt[]>>(ENDPOINTS.RECEIPTS, {
      warehouseId,
    });
    return response.data;
  },
  async getReceipt(id: number, warehouseId: number): Promise<Receipt> {
    const response = await apiClient.get<ApiResponse<Receipt>>(ENDPOINTS.RECEIPT(id), {
      warehouseId,
    });
    return response.data;
  },
  async createReceipt(payload: CreateReceiptPayload): Promise<Receipt> {
    const response = await apiClient.post<ApiResponse<Receipt>>(ENDPOINTS.RECEIPTS, payload);
    return response.data;
  },
  async confirmReceipt(payload: ConfirmReceiptPayload): Promise<ReceiptActionResult> {
    const response = await apiClient.post<ApiResponse<ReceiptActionResult>>(
      ENDPOINTS.CONFIRM_RECEIPT,
      payload
    );
    return response.data;
  },
  async cancelReceipt(payload: {
    receiptId: number;
    warehouseId: number;
  }): Promise<ReceiptActionResult> {
    const response = await apiClient.post<ApiResponse<ReceiptActionResult>>(
      ENDPOINTS.CANCEL_RECEIPT,
      payload
    );
    return response.data;
  },
  async getReceiptOptions(supplierId: number): Promise<ReceiptOption[]> {
    const response = await apiClient.get<ApiResponse<ReceiptOption[]>>(ENDPOINTS.RECEIPT_OPTIONS, {
      supplierId,
    });
    return response.data;
  },
  async getSupplierOptions(): Promise<InboundChoice[]> {
    const response = await apiClient.get<ApiResponse<InboundChoice[]>>(ENDPOINTS.SUPPLIER_OPTIONS);
    return response.data;
  },
  async getWarehouseOptions(): Promise<InboundChoice[]> {
    const response = await apiClient.get<ApiResponse<InboundChoice[]>>(ENDPOINTS.WAREHOUSE_OPTIONS);
    return response.data;
  },
  async getOpeningWarehouses(): Promise<InboundChoice[]> {
    const response = await apiClient.get<ApiResponse<InboundChoice[]>>(
      ENDPOINTS.OPENING_WAREHOUSES
    );
    return response.data;
  },
  async previewOpeningStock(file: File, warehouseId: number): Promise<OpeningStockPreview> {
    const form = new FormData();
    form.append('file', file);
    const response = await apiClient.postForm<ApiResponse<OpeningStockPreview>>(
      `${ENDPOINTS.OPENING_PREVIEW}?warehouseId=${warehouseId}`,
      form
    );
    return response.data;
  },
  async importOpeningStock(payload: {
    batchCode: string;
    warehouseId: number;
    items: OpeningStockItem[];
  }): Promise<OpeningStockImportResult> {
    const response = await apiClient.post<ApiResponse<OpeningStockImportResult>>(
      ENDPOINTS.OPENING_IMPORT,
      payload
    );
    return response.data;
  },
};
