export const PERMISSION = {
  OPERATION: {
    READ: 'OPERATION.READ',
    ASSIGN: 'OPERATION.ASSIGN',
    APPROVE: 'OPERATION.APPROVE',
  },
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
  AUDIT_LOG: {
    READ: 'AUDIT_LOG.READ',
  },
} as const;

type DeepStringValue<T> = T extends string
  ? T
  : { [Key in keyof T]: DeepStringValue<T[Key]> }[keyof T];

export type PermissionCode = DeepStringValue<typeof PERMISSION>;

export const PERMISSION_CODE_PATTERN = /^[A-Z][A-Z0-9_]*\.[A-Z][A-Z0-9_]*$/;

export interface PermissionDefinition {
  code: PermissionCode;
  module: string;
  action: string;
  description: string;
}

function definePermission(
  code: PermissionCode,
  description: string,
): PermissionDefinition {
  const [module, action] = code.split('.');
  return { code, module, action, description };
}

export const PERMISSION_DEFINITIONS = [
  definePermission(PERMISSION.OPERATION.READ, 'Read operational assignments'),
  definePermission(PERMISSION.OPERATION.ASSIGN, 'Assign operational staff'),
  definePermission(
    PERMISSION.OPERATION.APPROVE,
    'Approve assignments independently',
  ),
  definePermission(PERMISSION.USER.CREATE, 'Create users'),
  definePermission(PERMISSION.USER.READ, 'Read users and roles'),
  definePermission(PERMISSION.USER.UPDATE, 'Update users and role assignments'),
  definePermission(PERMISSION.USER.DELETE, 'Delete users'),
  definePermission(PERMISSION.INVENTORY.READ, 'Read inventory balances'),
  definePermission(PERMISSION.INVENTORY.RESERVE, 'Reserve inventory'),
  definePermission(
    PERMISSION.INVENTORY.DISPOSE,
    'Dispose near-expiry or expired inventory lots',
  ),
  definePermission(PERMISSION.OUTBOUND.ALLOCATE, 'Allocate outbound inventory'),
  definePermission(PERMISSION.OUTBOUND.READ, 'Read outbound operations'),
  definePermission(
    PERMISSION.OUTBOUND.RELEASE,
    'Release outbound reservations',
  ),
  definePermission(PERMISSION.OUTBOUND.CREATE, 'Create outbound sales orders'),
  definePermission(PERMISSION.OUTBOUND.RESERVE, 'Reserve outbound stock'),
  definePermission(PERMISSION.OUTBOUND.PICK, 'Create and confirm pick tasks'),
  definePermission(
    PERMISSION.OUTBOUND.SHIP,
    'Ship and deliver outbound orders',
  ),
  definePermission(
    PERMISSION.OUTBOUND.RETURN,
    'Receive customer returned goods',
  ),
  definePermission(PERMISSION.INBOUND.CREATE, 'Create inbound operations'),
  definePermission(PERMISSION.INBOUND.RECEIVE, 'Receive inbound goods'),
  definePermission(PERMISSION.PUTAWAY.CONFIRM, 'Confirm putaway operations'),
  definePermission(PERMISSION.STOCK.ADJUST, 'Request stock adjustments'),
  definePermission(
    PERMISSION.STOCK.READ,
    'Read stock adjustment and count requests',
  ),
  definePermission(
    PERMISSION.STOCK.APPROVE,
    'Approve or reject stock adjustments',
  ),
  definePermission(PERMISSION.CATEGORY.READ, 'Read categories'),
  definePermission(PERMISSION.CATEGORY.CREATE, 'Create categories'),
  definePermission(PERMISSION.CATEGORY.UPDATE, 'Update categories'),
  definePermission(PERMISSION.CATEGORY.DELETE, 'Delete categories'),
  definePermission(PERMISSION.UOM.READ, 'Read units of measure'),
  definePermission(PERMISSION.UOM.CREATE, 'Create units of measure'),
  definePermission(PERMISSION.UOM.UPDATE, 'Update units of measure'),
  definePermission(PERMISSION.UOM.DELETE, 'Delete units of measure'),
  definePermission(PERMISSION.SKU.READ, 'Read SKUs'),
  definePermission(PERMISSION.SKU.CREATE, 'Create SKUs'),
  definePermission(PERMISSION.SKU.UPDATE, 'Update SKUs'),
  definePermission(PERMISSION.BARCODE.CREATE, 'Create barcodes'),
  definePermission(PERMISSION.SUPPLIER.READ, 'Read suppliers'),
  definePermission(PERMISSION.SUPPLIER.CREATE, 'Create suppliers'),
  definePermission(PERMISSION.SUPPLIER.UPDATE, 'Update suppliers'),
  definePermission(PERMISSION.WAREHOUSE.READ, 'Read warehouses'),
  definePermission(PERMISSION.WAREHOUSE.CREATE, 'Create warehouses'),
  definePermission(PERMISSION.WAREHOUSE.UPDATE, 'Update warehouses'),
  definePermission(PERMISSION.WAREHOUSE.DELETE, 'Deactivate warehouses'),
  definePermission(PERMISSION.LOCATION.READ, 'Read locations'),
  definePermission(PERMISSION.LOCATION.CREATE, 'Create locations'),
  definePermission(PERMISSION.LOCATION.UPDATE, 'Update locations'),
  definePermission(PERMISSION.LOCATION.DELETE, 'Deactivate locations'),
  definePermission(PERMISSION.TRANSFER.CREATE, 'Create transfer requests'),
  definePermission(
    PERMISSION.TRANSFER.EXECUTE,
    'Execute internal location transfers',
  ),
  definePermission(
    PERMISSION.REPORT.READ,
    'Read WMS reports and stock ledger history',
  ),
  definePermission(PERMISSION.AUDIT_LOG.READ, 'Read system API audit logs'),
] as const satisfies readonly PermissionDefinition[];

export const PERMISSION_CODES = PERMISSION_DEFINITIONS.map(({ code }) => code);
