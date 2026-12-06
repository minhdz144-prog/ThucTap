import {
  PERMISSION_RESPONSE_SELECT,
  ROLE_RESPONSE_SELECT,
} from '../../../../common/constant';

import { Prisma } from '@prisma/client';

type DatabaseRole = Prisma.rolesGetPayload<{
  select: typeof ROLE_RESPONSE_SELECT;
}>;

type DatabasePermission = Prisma.permissionsGetPayload<{
  select: typeof PERMISSION_RESPONSE_SELECT;
}>;

export const mapPermissionToResponse = (permission: DatabasePermission) => ({
  id: permission.id.toString(),
  code: permission.code,
  module: permission.module,
  action: permission.action,
  description: permission.description,
});

export const mapRoleToResponse = (role: DatabaseRole) => ({
  id: role.id.toString(),
  code: role.code,
  name: role.name,
  description: role.description,
  isActive: role.is_active,
  createdAt: role.created_at.toISOString(),
  updatedAt: role.updated_at.toISOString(),
  permissions: role.role_permissions.map(({ permission }) =>
    mapPermissionToResponse(permission),
  ),
});

export type RoleResponse = ReturnType<typeof mapRoleToResponse>;

export { ROLE_RESPONSE_SELECT } from '../../../../common/constant';

export { PERMISSION_RESPONSE_SELECT } from '../../../../common/constant';
