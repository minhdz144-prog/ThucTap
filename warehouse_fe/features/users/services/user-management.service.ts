import { USERS_ENDPOINTS as ENDPOINTS } from '@/constants';

import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';

import type {
  CreateRolePayload,
  ManagedUser,
  Permission,
  Role,
  RoleAssignment,
  UpdateRolePayload,
  UserList,
  UpdateUserPayload,
  Warehouse,
} from '@/features/users/types/user-management.types';

export const userManagementService = {
  async getUser(id: string) {
    return (await apiClient.get<ApiResponse<ManagedUser>>(ENDPOINTS.USER(id))).data;
  },
  async updateUser(id: string, body: UpdateUserPayload) {
    return (await apiClient.patch<ApiResponse<ManagedUser>>(ENDPOINTS.USER(id), body)).data;
  },
  async lockUser(id: string) {
    return (await apiClient.post<ApiResponse<ManagedUser>>(ENDPOINTS.LOCK(id), {})).data;
  },
  async unlockUser(id: string) {
    return (await apiClient.post<ApiResponse<ManagedUser>>(ENDPOINTS.UNLOCK(id), {})).data;
  },
  async deleteUser(id: string) {
    return (await apiClient.delete<ApiResponse<boolean>>(ENDPOINTS.USER(id))).data;
  },
  async getRole(id: string) {
    return (await apiClient.get<ApiResponse<Role>>(ENDPOINTS.ROLE(id))).data;
  },
  async deleteRole(id: string) {
    return (await apiClient.delete<ApiResponse<Role>>(ENDPOINTS.ROLE(id))).data;
  },
  async getAvailableRoles() {
    return (await apiClient.get<ApiResponse<Role[]>>(ENDPOINTS.AVAILABLE_ROLES)).data.map((r) => ({
      ...r,
      isActive: true,
    }));
  },
  getUsers: (params: { page: number; pageSize: number; keyword?: string }) =>
    apiClient.get<UserList>(ENDPOINTS.USERS, params),
  async getRoles(): Promise<Role[]> {
    const response = await apiClient.get<ApiResponse<Role[]>>(ENDPOINTS.ROLES);
    return response.data;
  },
  async getPermissions(): Promise<Permission[]> {
    const response = await apiClient.get<ApiResponse<Permission[]>>(ENDPOINTS.PERMISSIONS);
    return response.data;
  },
  async createRole(payload: CreateRolePayload): Promise<Role> {
    const response = await apiClient.post<ApiResponse<Role>>(ENDPOINTS.ROLES, payload);
    return response.data;
  },
  async updateRole(roleId: string, payload: UpdateRolePayload): Promise<Role> {
    const response = await apiClient.patch<ApiResponse<Role>>(ENDPOINTS.ROLE(roleId), payload);
    return response.data;
  },
  async updateRolePermissions(roleId: string, permissionCodes: string[]): Promise<Role> {
    const response = await apiClient.put<ApiResponse<Role>>(ENDPOINTS.ROLE_PERMISSIONS(roleId), {
      permissionCodes,
    });
    return response.data;
  },
  async getWarehouses(): Promise<Warehouse[]> {
    const response = await apiClient.get<ApiResponse<Warehouse[]>>(ENDPOINTS.WAREHOUSES);
    return response.data;
  },
  async createUser(payload: {
    name: string;
    email: string;
    password: string;
    role: string;
    warehouseId?: number;
  }) {
    const response = await apiClient.post<ApiResponse<ManagedUser>>(ENDPOINTS.USERS, payload);
    return response.data;
  },
  async assignRole(userId: string, payload: { role: string; warehouseId?: number }) {
    const response = await apiClient.post<ApiResponse<RoleAssignment>>(
      ENDPOINTS.USER_ROLES(userId),
      payload
    );
    return response.data;
  },
  async revokeRole(userId: string, assignmentId: string): Promise<void> {
    await apiClient.delete<ApiResponse<boolean>>(ENDPOINTS.USER_ROLE(userId, assignmentId));
  },
};
