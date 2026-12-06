import { PERMISSION_CODES } from '../src/common/constant/permission.constant';

// These grants mirror controller requirements, including form lookup permissions.
const lookups = [
  'WAREHOUSE.READ',
  'LOCATION.READ',
  'SKU.READ',
  'UOM.READ',
  'SUPPLIER.READ',
  'CATEGORY.READ',
  'INVENTORY.READ',
  'REPORT.READ',
  'OPERATION.READ',
  'OPERATION.ASSIGN',
];
export const DEMO_ACCOUNTS = [
  {
    key: 'admin',
    role: 'ADMIN',
    name: 'Quản trị Demo',
    scope: 'GLOBAL',
    permissions: [...PERMISSION_CODES],
  },
  {
    key: 'manager',
    role: 'DEMO_MANAGER',
    name: 'Quản lý Kho Demo',
    scope: 'HCM',
    permissions: [
      ...lookups,
      'INBOUND.CREATE',
      'INBOUND.RECEIVE',
      'PUTAWAY.CONFIRM',
      'OUTBOUND.READ',
      'OUTBOUND.CREATE',
      'OUTBOUND.ALLOCATE',
      'OUTBOUND.RESERVE',
      'OUTBOUND.RELEASE',
      'OUTBOUND.PICK',
      'OUTBOUND.SHIP',
      'OUTBOUND.RETURN',
      'TRANSFER.CREATE',
      'TRANSFER.EXECUTE',
      'STOCK.READ',
      'STOCK.APPROVE',
      'OPERATION.APPROVE',
      'INVENTORY.DISPOSE',
    ],
  },
  {
    key: 'inbound',
    role: 'DEMO_INBOUND',
    name: 'Nhân viên Nhập & Cất Demo',
    scope: 'HCM',
    permissions: [
      ...lookups,
      'INBOUND.CREATE',
      'INBOUND.RECEIVE',
      'PUTAWAY.CONFIRM',
    ],
  },
  {
    key: 'outbound',
    role: 'DEMO_OUTBOUND',
    name: 'Nhân viên Đơn xuất Demo',
    scope: 'HCM',
    permissions: [
      ...lookups,
      'OUTBOUND.READ',
      'OUTBOUND.CREATE',
      'OUTBOUND.ALLOCATE',
      'OUTBOUND.RESERVE',
      'OUTBOUND.RELEASE',
    ],
  },
  {
    key: 'picker',
    role: 'DEMO_PICKER',
    name: 'Nhân viên Soạn & Đóng gói Demo',
    scope: 'HCM',
    permissions: [...lookups, 'OUTBOUND.READ', 'OUTBOUND.PICK'],
  },
  {
    key: 'shipping',
    role: 'DEMO_SHIPPING',
    name: 'Nhân viên Bàn giao Demo',
    scope: 'HCM',
    permissions: [...lookups, 'OUTBOUND.READ', 'OUTBOUND.SHIP'],
  },
  {
    key: 'qc',
    role: 'DEMO_QC',
    name: 'Nhân viên Trả hàng & QC Demo',
    scope: 'HCM',
    permissions: [...lookups, 'OUTBOUND.READ', 'OUTBOUND.RETURN'],
  },
  {
    key: 'counter',
    role: 'DEMO_COUNTER',
    name: 'Nhân viên Kiểm kê Demo',
    scope: 'HCM',
    permissions: [
      ...lookups,
      'STOCK.READ',
      'STOCK.ADJUST',
      'TRANSFER.CREATE',
      'TRANSFER.EXECUTE',
    ],
  },
  {
    key: 'auditor',
    role: 'DEMO_AUDITOR',
    name: 'Kiểm toán Chỉ đọc Demo',
    scope: 'HCM',
    permissions: [...lookups, 'OUTBOUND.READ', 'STOCK.READ'],
  },
  {
    key: 'branch',
    role: 'DEMO_AUDITOR',
    name: 'Kiểm toán Kho Đà Nẵng Demo',
    scope: 'DN',
    permissions: [...lookups, 'OUTBOUND.READ', 'STOCK.READ'],
  },
] as const;

export function demoRunDate(value: string): Date {
  if (!/^\d{8}$/.test(value)) throw new Error('DEMO_RUN_ID must be YYYYMMDD');
  const date = new Date(
    `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00:00Z`,
  );
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10).replace(/-/g, '') !== value
  )
    throw new Error('DEMO_RUN_ID is not a valid date');
  return date;
}
