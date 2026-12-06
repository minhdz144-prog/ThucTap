export interface AuthAssignment {
  role: string;
  warehouseId: string | null;
  warehouse: string | null;
  permissions: string[];
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatar?: string | null;
  assignments: AuthAssignment[];
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}
export interface AuthWarehouse {
  id: string;
  code: string;
  name: string;
}
