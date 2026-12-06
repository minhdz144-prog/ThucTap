import { DEFAULT_ROLE_LEVEL, ROLE_MANAGEMENT_LEVEL } from '@/constants';
import type { AuthUser } from '@/types/auth';
import type { ManagedUser } from '../types/user-management.types';

export const getRoleManagementLevel = (code: string): number =>
  Object.hasOwn(ROLE_MANAGEMENT_LEVEL, code) ? ROLE_MANAGEMENT_LEVEL[code] : DEFAULT_ROLE_LEVEL;

export function canAssignUserRole(
  actor: AuthUser | null,
  role: string,
  warehouseId: string | null
): boolean {
  if (!actor || !role) return false;
  const highestLevel = Math.max(
    0,
    ...actor.assignments
      .filter(
        (assignment) =>
          assignment.warehouseId === null ||
          (warehouseId !== null && assignment.warehouseId === warehouseId)
      )
      .map((assignment) => getRoleManagementLevel(assignment.role))
  );
  return highestLevel > getRoleManagementLevel(role);
}

export function canManageUserAccount(
  actor: AuthUser | null,
  target: ManagedUser | null | undefined,
  now = Date.now()
): boolean {
  if (!actor?.assignments.length || !target || actor.id === target.id) return false;
  const activeRoles = target.roles.filter(
    (role) => role.isActive && (role.expiresAt === null || Date.parse(role.expiresAt) > now)
  );
  if (!activeRoles.length)
    return actor.assignments.some((assignment) => assignment.warehouseId === null);
  return activeRoles.every((role) => canAssignUserRole(actor, role.roleCode, role.warehouseId));
}
