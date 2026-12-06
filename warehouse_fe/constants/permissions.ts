import type { ValueOf } from './types';
import { ROUTES } from './app';

// Known frontend actions mirror the backend catalog; API catalogs can contain additional codes.
export const PERMISSION = {
  OPERATION: { READ: 'OPERATION.READ', ASSIGN: 'OPERATION.ASSIGN', APPROVE: 'OPERATION.APPROVE' },
  USER: {
    CREATE: 'USER.CREATE',
    READ: 'USER.READ',
    UPDATE: 'USER.UPDATE',
    DELETE: 'USER.DELETE',
  },
  INVENTORY: {
    READ: 'INVENTORY.READ',
    RESERVE: 'INVENTORY.RESERVE',
    DISPOSE: 'INVENTORY.DISPOSE',
  },
  OUTBOUND: {
    ALLOCATE: 'OUTBOUND.ALLOCATE',
    READ: 'OUTBOUND.READ',
    RELEASE: 'OUTBOUND.RELEASE',
    CREATE: 'OUTBOUND.CREATE',
    RESERVE: 'OUTBOUND.RESERVE',
    PICK: 'OUTBOUND.PICK',
    SHIP: 'OUTBOUND.SHIP',
    RETURN: 'OUTBOUND.RETURN',
  },
  INBOUND: {
    CREATE: 'INBOUND.CREATE',
    RECEIVE: 'INBOUND.RECEIVE',
  },
  PUTAWAY: {
    CONFIRM: 'PUTAWAY.CONFIRM',
  },
  STOCK: {
    READ: 'STOCK.READ',
    APPROVE: 'STOCK.APPROVE',
    ADJUST: 'STOCK.ADJUST',
  },
  CATEGORY: {
    READ: 'CATEGORY.READ',
    CREATE: 'CATEGORY.CREATE',
    UPDATE: 'CATEGORY.UPDATE',
    DELETE: 'CATEGORY.DELETE',
  },
  UOM: {
    READ: 'UOM.READ',
    CREATE: 'UOM.CREATE',
    UPDATE: 'UOM.UPDATE',
    DELETE: 'UOM.DELETE',
  },
  SKU: {
    READ: 'SKU.READ',
    CREATE: 'SKU.CREATE',
    UPDATE: 'SKU.UPDATE',
  },
  BARCODE: {
    CREATE: 'BARCODE.CREATE',
  },
  SUPPLIER: {
    READ: 'SUPPLIER.READ',
    CREATE: 'SUPPLIER.CREATE',
    UPDATE: 'SUPPLIER.UPDATE',
  },
  WAREHOUSE: {
    READ: 'WAREHOUSE.READ',
    CREATE: 'WAREHOUSE.CREATE',
    UPDATE: 'WAREHOUSE.UPDATE',
    DELETE: 'WAREHOUSE.DELETE',
  },
  LOCATION: {
    READ: 'LOCATION.READ',
    CREATE: 'LOCATION.CREATE',
    UPDATE: 'LOCATION.UPDATE',
    DELETE: 'LOCATION.DELETE',
  },
  TRANSFER: {
    CREATE: 'TRANSFER.CREATE',
    EXECUTE: 'TRANSFER.EXECUTE',
  },
  REPORT: {
    READ: 'REPORT.READ',
  },
} as const;
type DeepStringValue<T> = T extends string ? T : { [K in keyof T]: DeepStringValue<T[K]> }[keyof T];
export type PermissionCode = DeepStringValue<typeof PERMISSION>;
export const PERMISSION_CODES = Object.values(PERMISSION).flatMap(Object.values);
export const PERMISSION_MODULE = {
  OPERATION: 'OPERATION',
  USER: 'USER',
  INVENTORY: 'INVENTORY',
  OUTBOUND: 'OUTBOUND',
  INBOUND: 'INBOUND',
  PUTAWAY: 'PUTAWAY',
  STOCK: 'STOCK',
  CATEGORY: 'CATEGORY',
  UOM: 'UOM',
  SKU: 'SKU',
  BARCODE: 'BARCODE',
  SUPPLIER: 'SUPPLIER',
  WAREHOUSE: 'WAREHOUSE',
  LOCATION: 'LOCATION',
  TRANSFER: 'TRANSFER',
  REPORT: 'REPORT',
  PRODUCT: 'PRODUCT',
  ROLE: 'ROLE',
  LEDGER: 'LEDGER',
  OTHER: 'OTHER',
} as const;
export type PermissionModule = ValueOf<typeof PERMISSION_MODULE>;

export const PERMISSION_MODULE_LABELS: Record<string, string> = {
  [PERMISSION_MODULE.OPERATION]: 'Phân công và phê duyệt',
  [PERMISSION_MODULE.BARCODE]: 'Mã vạch',
  [PERMISSION_MODULE.CATEGORY]: 'Danh mục',
  [PERMISSION_MODULE.SKU]: 'Sản phẩm / SKU',
  [PERMISSION_MODULE.PRODUCT]: 'Sản phẩm',
  [PERMISSION_MODULE.UOM]: 'Đơn vị tính',
  [PERMISSION_MODULE.SUPPLIER]: 'Nhà cung cấp',
  [PERMISSION_MODULE.WAREHOUSE]: 'Kho',
  [PERMISSION_MODULE.LOCATION]: 'Vị trí kho',
  [PERMISSION_MODULE.INVENTORY]: 'Tồn kho',
  [PERMISSION_MODULE.STOCK]: 'Điều chỉnh tồn kho',
  [PERMISSION_MODULE.INBOUND]: 'Nhập hàng',
  [PERMISSION_MODULE.OUTBOUND]: 'Xuất hàng',
  [PERMISSION_MODULE.PUTAWAY]: 'Cất hàng',
  [PERMISSION_MODULE.TRANSFER]: 'Điều chuyển',
  [PERMISSION_MODULE.USER]: 'Người dùng',
  [PERMISSION_MODULE.ROLE]: 'Vai trò',
  [PERMISSION_MODULE.REPORT]: 'Báo cáo',
  [PERMISSION_MODULE.LEDGER]: 'Sổ kho',
};
export const PERMISSION_ACTION = {
  READ: 'READ',
  VIEW: 'VIEW',
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  EDIT: 'EDIT',
  DELETE: 'DELETE',
  EXPORT: 'EXPORT',
  IMPORT: 'IMPORT',
  APPROVE: 'APPROVE',
  MANAGE: 'MANAGE',
  CONFIRM: 'CONFIRM',
  CANCEL: 'CANCEL',
  RECEIVE: 'RECEIVE',
  PICK: 'PICK',
  PACK: 'PACK',
  SHIP: 'SHIP',
  ADJUST: 'ADJUST',
  EXECUTE: 'EXECUTE',
  RESERVE: 'RESERVE',
  ALLOCATE: 'ALLOCATE',
  RELEASE: 'RELEASE',
  RETURN: 'RETURN',
  DISPOSE: 'DISPOSE',
} as const;
export const PERMISSION_ACTION_LABELS: Record<string, string> = {
  [PERMISSION_ACTION.READ]: 'Xem',
  [PERMISSION_ACTION.VIEW]: 'Xem',
  [PERMISSION_ACTION.CREATE]: 'Tạo',
  [PERMISSION_ACTION.UPDATE]: 'Chỉnh sửa',
  [PERMISSION_ACTION.EDIT]: 'Chỉnh sửa',
  [PERMISSION_ACTION.DELETE]: 'Xóa',
  [PERMISSION_ACTION.EXPORT]: 'Xuất',
  [PERMISSION_ACTION.IMPORT]: 'Nhập',
  [PERMISSION_ACTION.APPROVE]: 'Duyệt',
  [PERMISSION_ACTION.MANAGE]: 'Quản lý',
  [PERMISSION_ACTION.CONFIRM]: 'Xác nhận',
  [PERMISSION_ACTION.CANCEL]: 'Hủy',
  [PERMISSION_ACTION.RECEIVE]: 'Nhận hàng',
  [PERMISSION_ACTION.PICK]: 'Lấy hàng',
  [PERMISSION_ACTION.PACK]: 'Đóng gói',
  [PERMISSION_ACTION.SHIP]: 'Giao hàng',
  [PERMISSION_ACTION.ADJUST]: 'Điều chỉnh',
  [PERMISSION_ACTION.EXECUTE]: 'Thực hiện',
  [PERMISSION_ACTION.RESERVE]: 'Giữ hàng',
  [PERMISSION_ACTION.ALLOCATE]: 'Phân bổ',
  [PERMISSION_ACTION.RELEASE]: 'Giải phóng',
  [PERMISSION_ACTION.RETURN]: 'Trả hàng',
  [PERMISSION_ACTION.DISPOSE]: 'Hủy lô',
};
export const PERMISSION_ACTION_ORDER = Object.keys(PERMISSION_ACTION_LABELS);

export type PermissionAction = ValueOf<typeof PERMISSION_ACTION>;

export const MODULE_ACCESS = { FULL: 'full', PARTIAL: 'partial', NONE: 'none' } as const;
export type ModuleAccess = ValueOf<typeof MODULE_ACCESS>;
export const MODULE_FILTER = { ALL: 'all', ...MODULE_ACCESS } as const;
export type ModuleFilter = ValueOf<typeof MODULE_FILTER>;
export const MODULE_ACCESS_ORDER: Record<ModuleAccess, number> = {
  [MODULE_ACCESS.FULL]: 0,
  [MODULE_ACCESS.PARTIAL]: 1,
  [MODULE_ACCESS.NONE]: 2,
};
export const MODULE_FILTERS: { value: ModuleFilter; label: string }[] = [
  { value: MODULE_FILTER.ALL, label: 'Tất cả module' },
  { value: MODULE_FILTER.FULL, label: 'Được cấp đầy đủ' },
  { value: MODULE_FILTER.PARTIAL, label: 'Được cấp một phần' },
  { value: MODULE_FILTER.NONE, label: 'Chưa được cấp' },
];
export const MODULE_ACCESS_LABELS: Record<ModuleAccess, string> = {
  [MODULE_ACCESS.FULL]: 'Đầy đủ',
  [MODULE_ACCESS.PARTIAL]: 'Một phần',
  [MODULE_ACCESS.NONE]: 'Chưa cấp',
};

// Module access comes from the permission codes returned by /auth/login and /auth/me.
// A route is visible when at least one of its modules is present in the current warehouse.
export const ROUTE_MODULES: Record<string, readonly PermissionModule[]> = {
  [ROUTES.INBOUND]: [PERMISSION_MODULE.INBOUND, PERMISSION_MODULE.PUTAWAY],
  [ROUTES.PUTAWAY]: [PERMISSION_MODULE.PUTAWAY],
  [ROUTES.TRANSFER]: [PERMISSION_MODULE.TRANSFER],
  [ROUTES.OPENING_STOCK]: [PERMISSION_MODULE.STOCK],
  [ROUTES.OUTBOUND]: [PERMISSION_MODULE.OUTBOUND],
  [ROUTES.RETURNS]: [PERMISSION_MODULE.OUTBOUND, PERMISSION_MODULE.REPORT],
  [ROUTES.CYCLE_COUNTS]: [PERMISSION_MODULE.STOCK],
  [ROUTES.INVENTORY]: [PERMISSION_MODULE.INVENTORY, PERMISSION_MODULE.STOCK],
  [ROUTES.LOCATIONS]: [PERMISSION_MODULE.LOCATION, PERMISSION_MODULE.WAREHOUSE],
  [ROUTES.LEDGER]: [PERMISSION_MODULE.REPORT],
  [ROUTES.REPORTS]: [PERMISSION_MODULE.REPORT],
  [ROUTES.MASTER_DATA]: [
    PERMISSION_MODULE.SKU,
    PERMISSION_MODULE.BARCODE,
    PERMISSION_MODULE.CATEGORY,
    PERMISSION_MODULE.UOM,
  ],
  [ROUTES.SUPPLIERS]: [PERMISSION_MODULE.SUPPLIER],
  [ROUTES.USERS]: [PERMISSION_MODULE.USER],
  [ROUTES.PERMISSIONS]: [PERMISSION_MODULE.USER],
};
