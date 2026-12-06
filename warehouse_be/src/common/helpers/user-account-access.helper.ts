import { getRoleManagementLevel } from '../constant/role-hierarchy.constant';

export interface AccountRoleScope {
  role: string;
  warehouseId: bigint | null;
}

export function canAssignAccountRole(
  assignments: readonly AccountRoleScope[],
  role: string,
  warehouseId: bigint | null,
): boolean {
  const highestLevel = Math.max(
    0,
    ...assignments
      .filter(
        (assignment) =>
          assignment.warehouseId === null ||
          (warehouseId !== null && assignment.warehouseId === warehouseId),
      )
      .map((assignment) => getRoleManagementLevel(assignment.role)),
  );
  return highestLevel > getRoleManagementLevel(role);
}

export function canManageAccountRoles(
  assignments: readonly AccountRoleScope[],
  targetRoles: readonly AccountRoleScope[],
): boolean {
  // Account-wide changes must cover every active scope, including the global one.
  if (!targetRoles.length)
    return assignments.some((assignment) => assignment.warehouseId === null);
  return targetRoles.every((target) =>
    canAssignAccountRole(assignments, target.role, target.warehouseId),
  );
}
