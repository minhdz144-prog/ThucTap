export const ROLE_CODE = {
  ADMIN: 'ADMIN',
  WH_MANAGER: 'WH_MANAGER',
  STAFF: 'STAFF',
  INVENTORY_AUDITOR: 'INVENTORY_AUDITOR',
  RECEIVER: 'RECEIVER',
  VIEWER: 'VIEWER',
} as const;
export const SYSTEM_ACTOR_USERNAME = 'SYSTEM';
export const TOKEN_TYPE = { ACCESS: 'access', REFRESH: 'refresh' } as const;
export const AUTH_POLICY = {
  BCRYPT_ROUNDS: 10,
  MAX_FAILED_LOGIN_ATTEMPTS: 5,
  LOCK_DURATION_MS: 15 * 60_000,
  SEED_PASSWORD_MIN_LENGTH: 12,
} as const;
export const PERMISSION_KEY = 'required_permission';
export const ROLES_KEY = 'required_roles';
export const IS_PUBLIC_KEY = 'IS_PUBLIC_KEY';
export const HASH_ALGORITHM = 'sha256';
export const AUTH_STRATEGY = { PROTECT: 'protect', JWT: 'jwt' } as const;
export const WAREHOUSE_SCOPE_MODE = {
  PUBLIC: 'public',
  GLOBAL: 'global',
  MULTIPLE: 'multiple',
  SELECTED: 'selected',
} as const;
export const HASH_ENCODING = 'hex';
export const HASH_PREFIX_LENGTH = 20;
