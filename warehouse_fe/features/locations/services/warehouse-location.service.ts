import { LOCATIONS_ENDPOINTS as ENDPOINTS } from '@/constants';

import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';

import type {
  LocationPayload,
  Warehouse,
  WarehouseLocation,
  WarehousePayload,
} from '@/features/locations/types/warehouse-location.types';

export const warehouseLocationService = {
  async getWarehouse(id: number) {
    return (await apiClient.get<ApiResponse<Warehouse>>(ENDPOINTS.WAREHOUSE(id))).data;
  },
  async getLocation(id: number) {
    return (await apiClient.get<ApiResponse<WarehouseLocation>>(ENDPOINTS.LOCATION(id))).data;
  },
  async getWarehouses(): Promise<Warehouse[]> {
    const response = await apiClient.get<ApiResponse<Warehouse[]>>(ENDPOINTS.WAREHOUSES);
    return response.data;
  },
  async getLocations(warehouseId?: number): Promise<WarehouseLocation[]> {
    const response = await apiClient.get<ApiResponse<WarehouseLocation[]>>(
      ENDPOINTS.LOCATIONS,
      ...(warehouseId === undefined ? [] : [{ warehouseId }])
    );
    return response.data;
  },
  async getTree(warehouseId: number): Promise<WarehouseLocation[]> {
    const response = await apiClient.get<ApiResponse<WarehouseLocation[]>>(
      ENDPOINTS.TREE(warehouseId)
    );
    return response.data;
  },
  async createWarehouse(payload: WarehousePayload): Promise<Warehouse> {
    const response = await apiClient.post<ApiResponse<Warehouse>>(ENDPOINTS.WAREHOUSES, payload);
    return response.data;
  },
  async updateWarehouse(id: number, payload: Omit<WarehousePayload, 'code'>): Promise<Warehouse> {
    const response = await apiClient.put<ApiResponse<Warehouse>>(ENDPOINTS.WAREHOUSE(id), payload);
    return response.data;
  },
  async deactivateWarehouse(id: number): Promise<Warehouse> {
    const response = await apiClient.delete<ApiResponse<Warehouse>>(ENDPOINTS.WAREHOUSE(id));
    return response.data;
  },
  async createLocation(payload: LocationPayload): Promise<WarehouseLocation> {
    const response = await apiClient.post<ApiResponse<WarehouseLocation>>(
      ENDPOINTS.LOCATIONS,
      payload
    );
    return response.data;
  },
  async updateLocation(
    id: number,
    payload: Pick<LocationPayload, 'code' | 'purpose' | 'maxWeight' | 'maxVolume' | 'isPickable'>
  ): Promise<WarehouseLocation> {
    const response = await apiClient.put<ApiResponse<WarehouseLocation>>(
      ENDPOINTS.LOCATION(id),
      payload
    );
    return response.data;
  },
  async deactivateLocation(id: number): Promise<WarehouseLocation> {
    const response = await apiClient.delete<ApiResponse<WarehouseLocation>>(ENDPOINTS.LOCATION(id));
    return response.data;
  },
};
