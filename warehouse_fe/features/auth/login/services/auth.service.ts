import { AUTH_WAREHOUSES_ENDPOINT, AUTH_ENDPOINTS as ENDPOINTS } from '@/constants';

import type { LoginRequest, LoginResponse } from '@/features/auth/login/types/auth.types';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type { AuthSession, AuthUser, AuthWarehouse } from '@/types/auth';

export const authApi = {
  workingWarehouses: async (): Promise<AuthWarehouse[]> => {
    const response = await apiClient.get<ApiResponse<AuthWarehouse[]>>(AUTH_WAREHOUSES_ENDPOINT);
    return response.data;
  },
  login: async (credentials: LoginRequest): Promise<LoginResponse> => {
    const response = await apiClient.post<ApiResponse<AuthSession>>(ENDPOINTS.LOGIN, credentials);
    return response.data;
  },

  profile: async (): Promise<AuthUser> => {
    const response = await apiClient.get<ApiResponse<AuthUser>>(ENDPOINTS.PROFILE);
    return response.data;
  },

  logout: async (): Promise<void> => {
    await apiClient.post<ApiResponse<boolean>>(ENDPOINTS.LOGOUT);
  },
};
