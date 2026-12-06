import {
  ACTIVE_ROLE_RESPONSE_SELECT,
  ROLE_ASSIGNMENT_RESPONSE_INCLUDE,
  USER_RESPONSE_INCLUDE,
} from '../../../../common/constant';

import { Prisma } from '@prisma/client';
import { mapKeysToCamelCase } from '../../../../common/helpers/case-mapper.helper';

type DatabaseUser = Prisma.usersGetPayload<{
  include: typeof USER_RESPONSE_INCLUDE;
}>;

type DatabaseRoleAssignment = Prisma.user_rolesGetPayload<{
  include: typeof ROLE_ASSIGNMENT_RESPONSE_INCLUDE;
}>;

type DatabaseRole = Prisma.rolesGetPayload<{
  select: typeof ACTIVE_ROLE_RESPONSE_SELECT;
}>;

const toIsoString = (value: Date | null): string | null =>
  value ? value.toISOString() : null;

/**
 * Defines the public user shape and deliberately excludes authentication and
 * audit-only fields before the generic snake_case mapper runs.
 */
export const mapDatabaseUserToResponse = (user: DatabaseUser) => ({
  ...mapKeysToCamelCase({
    id: user.id.toString(),
    username: user.username ?? null,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone ?? null,
    gender: user.gender ?? null,
    birth_day: toIsoString(user.birth_day),
    avatar: user.avatar ?? null,
    status: user.status,
    created_at: user.created_at.toISOString(),
    updated_at: user.updated_at.toISOString(),
  }),
  roles: user.user_roles.map((assignment) =>
    mapKeysToCamelCase({
      id: assignment.id.toString(),
      role_code: assignment.role.code,
      role_name: assignment.role.name,
      warehouse_id: assignment.warehouse_id?.toString() ?? null,
      warehouse_code: assignment.warehouse?.code ?? null,
      warehouse_name: assignment.warehouse?.name ?? null,
      is_active: assignment.is_active && assignment.role.is_active,
      expires_at: toIsoString(assignment.expires_at),
    }),
  ),
});

export const mapRoleAssignmentToResponse = (
  assignment: DatabaseRoleAssignment,
) =>
  mapKeysToCamelCase({
    id: assignment.id.toString(),
    user_id: assignment.user_id.toString(),
    role_id: assignment.role_id.toString(),
    role_code: assignment.role.code,
    role_name: assignment.role.name,
    warehouse_id: assignment.warehouse_id?.toString() ?? null,
    warehouse_code: assignment.warehouse?.code ?? null,
    warehouse_name: assignment.warehouse?.name ?? null,
    is_active: assignment.is_active && assignment.role.is_active,
    expires_at: toIsoString(assignment.expires_at),
  });

export const mapRoleToResponse = (role: DatabaseRole) => ({
  id: role.id.toString(),
  code: role.code,
  name: role.name,
  description: role.description,
  permissions: role.role_permissions.map(({ permission }) => ({
    code: permission.code,
    description: permission.description,
    module: permission.module,
    action: permission.action,
  })),
});

export type UserResponse = ReturnType<typeof mapDatabaseUserToResponse>;

export interface UserListResponse {
  page: number;
  pageSize: number;
  totalItem: number;
  totalPage: number;
  items: UserResponse[];
}

export { USER_RESPONSE_INCLUDE } from '../../../../common/constant';

export { ROLE_ASSIGNMENT_RESPONSE_INCLUDE } from '../../../../common/constant';

export { ACTIVE_ROLE_RESPONSE_SELECT } from '../../../../common/constant';
