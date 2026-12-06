import type { WarehouseSummary } from '@/types/warehouse';

export interface RoleAssignment {
  id: string;
  roleCode: string;
  roleName: string;
  warehouseId: string | null;
  warehouseName: string | null;
  isActive: boolean;
  expiresAt: string | null;
}

export interface ManagedUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  gender?: string | null;
  birthDay?: string | null;
  status: string;
  roles: RoleAssignment[];
}

export type UserAccountAction = 'view' | 'edit' | 'lock' | 'unlock' | 'delete';
export interface UserAccountSelection {
  user: ManagedUser;
  action: UserAccountAction;
}

export interface UpdateUserPayload {
  name?: string;
  email?: string;
  password?: string;
  phone?: string;
  gender?: string;
  birthDay?: string;
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  permissions: Permission[];
}

export interface Permission {
  id?: string;
  code: string;
  description: string | null;
  module: string;
  action: string;
}

export interface CreateRolePayload {
  code: string;
  name: string;
  description?: string;
  permissionCodes: string[];
}

export interface UpdateRolePayload {
  name?: string;
  description?: string | null;
  isActive?: boolean;
}

export type Warehouse = WarehouseSummary;

export interface UserList {
  page: number;
  pageSize: number;
  totalItem: number;
  totalPage: number;
  items: ManagedUser[];
}
