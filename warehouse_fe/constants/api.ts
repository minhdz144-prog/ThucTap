import { CLOUDINARY_CLOUD_NAME } from './upload';
export const AUTH_ENDPOINTS = {
  LOGIN: '/auth/login',
  PROFILE: '/auth/me',
  LOGOUT: '/auth/logout',
} as const;
export const LOCATIONS_ENDPOINTS = {
  WAREHOUSES: '/master-data/warehouses',
  WAREHOUSE: (id: number) => `/master-data/warehouses/${id}`,
  LOCATIONS: '/master-data/locations',
  LOCATION: (id: number) => `/master-data/locations/${id}`,
  TREE: (id: number) => `/master-data/warehouses/${id}/location-tree`,
} as const;
export const MASTER_DATA_ENDPOINTS = {
  LOOKUP: (code: string) => `/master-data/lookup/barcode/${encodeURIComponent(code)}`,
  CONVERT: '/master-data/uoms/convert',
  SKUS: '/master-data/skus',
  SKU: (id: number) => `/master-data/skus/${id}`,
  SKU_LABEL: (skuId: string, uomId: string) => `/master-data/skus/${skuId}/uoms/${uomId}/label`,
  BARCODES: '/master-data/barcodes',
  BARCODE_TARGETS: '/master-data/barcode-targets',
  CATEGORIES: '/master-data/categories',
  CATEGORY: (id: number) => `/master-data/categories/${id}`,
  UOMS: '/master-data/uoms',
  UOM: (id: number) => `/master-data/uoms/${id}`,
} as const;
export const SUPPLIERS_ENDPOINTS = {
  SUPPLIERS: '/master-data/suppliers',
  SUPPLIER: (id: number) => `/master-data/suppliers/${id}`,
  SKU_SUPPLIERS: '/master-data/sku-suppliers',
  SKU_SUPPLIER: (id: number) => `/master-data/sku-suppliers/${id}`,
} as const;
export const INBOUND_ENDPOINTS = {
  RECEIPT_LIST: '/inbound/receipts/list',
  VALIDATE_LOT: '/inbound/lots/validate',
  RECEIPTS: '/inbound/receipts',
  RECEIPT: (id: number) => `/inbound/receipts/${id}`,
  CONFIRM_RECEIPT: '/inbound/receipts/confirm',
  CANCEL_RECEIPT: '/inbound/receipts/cancel',
  RECEIPT_OPTIONS: '/inbound/receipt-options',
  SUPPLIER_OPTIONS: '/inbound/supplier-options',
  WAREHOUSE_OPTIONS: '/inbound/warehouse-options',
  OPENING_WAREHOUSES: '/inbound/opening-stock/warehouses',
  OPENING_PREVIEW: '/inbound/opening-stock/preview',
  OPENING_IMPORT: '/inbound/opening-stock',
} as const;
export const WORKFLOWS_ENDPOINTS = {
  SUGGEST_PUTAWAY: '/inbound/putaway/suggest',
  CONFIRM_PUTAWAY: '/inbound/putaway/confirm',
  CREATE_TRANSFER: '/transfer/request',
} as const;
export const USERS_ENDPOINTS = {
  USER: (id: string) => `/users/${id}`,
  LOCK: (id: string) => `/users/${id}/lock`,
  UNLOCK: (id: string) => `/users/${id}/unlock`,
  AVAILABLE_ROLES: '/users/roles',
  USERS: '/users',
  ROLES: '/roles',
  ROLE: (roleId: string) => `/roles/${roleId}`,
  PERMISSIONS: '/roles/permissions',
  ROLE_PERMISSIONS: (roleId: string) => `/roles/${roleId}/permissions`,
  USER_ROLES: (userId: string) => `/users/${userId}/roles`,
  USER_ROLE: (userId: string, assignmentId: string) => `/users/${userId}/roles/${assignmentId}`,
  WAREHOUSES: '/master-data/warehouses',
} as const;
export const SKU_IMAGE_ENDPOINTS = {
  UPLOAD: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
} as const;
export const AUTH_REFRESH_ENDPOINT = '/auth/refresh';
export const AUTH_WAREHOUSES_ENDPOINT = '/auth/warehouses';
export const REPORT_ENDPOINTS = {
  INVENTORY: '/reports/inventory-visual',
  LEDGER: '/reports/stock-ledger-history',
} as const;
export const INVENTORY_ENDPOINT = '/inventory';
export const INVENTORY_DETAIL_ENDPOINT = (id: string) => `/inventory/${encodeURIComponent(id)}`;
export const OUTBOUND_ENDPOINTS = {
  DISPATCH: '/outbound/dispatches',
  DISPATCH_HISTORY: (id: string) => `/outbound/orders/${id}/dispatches`,
  CANCEL: (id: number) => `/outbound/orders/${id}/cancel`,
  RELEASE_ONE: (id: number, reservationId: number) =>
    `/outbound/orders/${id}/reservations/${reservationId}/release`,
  CATCH_WEIGHT: '/outbound/catch-weight',
  PICK_TASK: (id: number) => `/outbound/pick-tasks/${id}`,
  ALLOCATIONS: (id: number) => `/outbound/orders/${id}/allocations`,
  RESERVATIONS: (id: number) => `/outbound/orders/${id}/reservations`,
  SHORTAGES: (id: number) => `/outbound/orders/${id}/shortages`,
  ORDER_PACKAGES: (id: number) => `/outbound/orders/${id}/packages`,
  ORDERS: '/outbound/orders',
  ORDER: (id: number) => `/outbound/orders/${id}`,
  ALLOCATE: '/outbound/allocate',
  RESERVE: '/outbound/reserve',
  SHORTAGE: '/outbound/handle-shortage',
  RELEASE: (id: number) => `/outbound/orders/${id}/release`,
  PICK_TASKS: '/outbound/pick-tasks',
  START_PICK: (id: number) => `/outbound/pick-tasks/${id}/start`,
  CONFIRM_PICK: '/outbound/confirm-pick',
  PACKAGES: '/outbound/packages',
  CONFIRM_PACK: (id: number) => `/outbound/packages/${id}/confirm`,
  CANCEL_PACK: (id: number) => `/outbound/packages/${id}/cancel`,
  SHIP: '/outbound/ship',
} as const;

export const MOVEMENT_ENDPOINTS = {
  putaway: {
    LIST: '/inbound/putaway/tasks',
    DETAIL: (id: number) => `/inbound/putaway/tasks/${id}`,
    ACTION: (id: number, action: 'start' | 'cancel' | 'confirm') =>
      `/inbound/putaway/tasks/${id}/${action}`,
  },
  transfer: {
    LIST: '/transfer/requests',
    DETAIL: (id: number) => `/transfer/requests/${id}`,
    ACTION: (id: number, action: 'start' | 'cancel' | 'confirm') =>
      `/transfer/requests/${id}/${action}`,
  },
  PENDING: '/inbound/putaway/pending-stock',
} as const;

export const RETURNS_ENDPOINTS = {
  RECEIVE: '/outbound/returns',
  LIST: '/reports/stock-ledger',
  DETAIL: (no: string) => `/outbound/returns/${encodeURIComponent(no)}`,
  QUOTA: (id: number) => `/outbound/orders/${id}/returnable-items`,
  ACTION: (no: string, action: 'qc' | 'destroy' | 'reverse') =>
    `/outbound/returns/${encodeURIComponent(no)}/${action}`,
} as const;
export const CYCLE_COUNT_ENDPOINTS = {
  LIST: '/cycle-counts',
  DETAIL: (id: string) => `/cycle-counts/${encodeURIComponent(id)}`,
  ACTION: (id: string, action: 'submit' | 'approve' | 'reject' | 'cancel') =>
    `/cycle-counts/${encodeURIComponent(id)}/${action}`,
} as const;

export const STOCK_ADJUSTMENT_ENDPOINTS = {
  LIST: '/stock-adjustments',
  REVIEW: (id: string, action: 'approve' | 'reject') => `/stock-adjustments/${id}/${action}`,
} as const;
