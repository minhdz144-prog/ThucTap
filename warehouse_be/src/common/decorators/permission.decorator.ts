import { PERMISSION_KEY, PermissionCode, ROLES_KEY } from '../constant';
import { SetMetadata } from '@nestjs/common';

export { PERMISSION_KEY } from '../constant';
export const RequirePermission = (code: PermissionCode | string) =>
  SetMetadata(PERMISSION_KEY, code);
export const RequirePermissions = (...codes: (PermissionCode | string)[]) =>
  SetMetadata(PERMISSION_KEY, codes);
export { ROLES_KEY } from '../constant';
export const RequireRoles = (...codes: string[]) =>
  SetMetadata(ROLES_KEY, codes);
