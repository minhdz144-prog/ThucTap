import type { ValueOf } from './types';
export const USER_ROLE = {
  ADMIN: 'admin',
  MANAGER: 'manager',
  SUPERVISOR: 'supervisor',
  RECEIVER: 'receiver',
  PICKER: 'picker',
  INVENTORY_CONTROLLER: 'inventory_controller',
  VIEWER: 'viewer',
} as const;
export type UserRole = ValueOf<typeof USER_ROLE>;
export const ROLE_CODE = {
  ADMIN: 'ADMIN',
  WH_MANAGER: 'WH_MANAGER',
  SUPERVISOR: 'SUPERVISOR',
  RECEIVER: 'RECEIVER',
  PICKER: 'PICKER',
  INV_CONTROLLER: 'INV_CONTROLLER',
  VIEWER: 'VIEWER',
} as const;
export const ROLE_MAP: Record<string, UserRole> = {
  DEMO_MANAGER: USER_ROLE.MANAGER,
  DEMO_INBOUND: USER_ROLE.RECEIVER,
  DEMO_PICKER: USER_ROLE.PICKER,
  DEMO_COUNTER: USER_ROLE.INVENTORY_CONTROLLER,
  DEMO_AUDITOR: USER_ROLE.VIEWER,
  [ROLE_CODE.ADMIN]: USER_ROLE.ADMIN,
  [ROLE_CODE.WH_MANAGER]: USER_ROLE.MANAGER,
  [ROLE_CODE.SUPERVISOR]: USER_ROLE.SUPERVISOR,
  [ROLE_CODE.RECEIVER]: USER_ROLE.RECEIVER,
  [ROLE_CODE.PICKER]: USER_ROLE.PICKER,
  [ROLE_CODE.INV_CONTROLLER]: USER_ROLE.INVENTORY_CONTROLLER,
  [ROLE_CODE.VIEWER]: USER_ROLE.VIEWER,
};
export const ROLE_PRIORITY: UserRole[] = [
  USER_ROLE.ADMIN,
  USER_ROLE.MANAGER,
  USER_ROLE.SUPERVISOR,
  USER_ROLE.INVENTORY_CONTROLLER,
  USER_ROLE.RECEIVER,
  USER_ROLE.PICKER,
  USER_ROLE.VIEWER,
];

// Management levels are independent of display priority and permission count.
// Keep this policy aligned with the backend role-hierarchy.constant.ts.
export const DEFAULT_ROLE_LEVEL = 20;
export const ROLE_MANAGEMENT_LEVEL: Readonly<Record<string, number>> = {
  ADMIN: 60,
  WH_MANAGER: 50,
  SUPERVISOR: 40,
  INV_CONTROLLER: 30,
  INVENTORY_AUDITOR: 30,
  RECEIVER: 20,
  PICKER: 20,
  STAFF: 20,
  VIEWER: 10,
};

export const ROLE_LABELS: Record<UserRole, string> = {
  [USER_ROLE.ADMIN]: 'Quản trị hệ thống',
  [USER_ROLE.MANAGER]: 'Quản lý kho',
  [USER_ROLE.SUPERVISOR]: 'Giám sát',
  [USER_ROLE.RECEIVER]: 'Nhân viên nhận hàng',
  [USER_ROLE.PICKER]: 'Nhân viên lấy hàng',
  [USER_ROLE.INVENTORY_CONTROLLER]: 'Kiểm soát tồn',
  [USER_ROLE.VIEWER]: 'Chỉ xem',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  [USER_ROLE.ADMIN]: 'Quản trị',
  [USER_ROLE.MANAGER]: 'Quản lý',
  [USER_ROLE.SUPERVISOR]: 'Giám sát',
  [USER_ROLE.RECEIVER]: 'Nhận hàng',
  [USER_ROLE.PICKER]: 'Picker',
  [USER_ROLE.INVENTORY_CONTROLLER]: 'Kiểm soát tồn',
  [USER_ROLE.VIEWER]: 'Xem',
};

export const LANGUAGE = { VI: 'vi', EN: 'en' } as const;
export type AppLanguage = ValueOf<typeof LANGUAGE>;
export const SUPPORTED_LANGUAGES = Object.values(LANGUAGE);
export const WAREHOUSE_SCOPE = {
  ALL: 'all',
  UNASSIGNED: 'unassigned',
  PREFIX: 'warehouse:',
} as const;
