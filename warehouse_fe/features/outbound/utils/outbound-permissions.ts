import { USER_ROLE, type UserRole } from '@/constants';
export function canChooseSubstitution(roles: readonly UserRole[]) {
  return roles.includes(USER_ROLE.ADMIN) || roles.includes(USER_ROLE.MANAGER);
}
