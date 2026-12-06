export const APP_NAME = 'Stockflow Mini-WMS';
export const APP_VERSION = '1.0.0';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.example.com';
export const API_TIMEOUT = 30000;
export const API_QUERY_MAX_RETRIES = 2;
export const API_QUERY_RETRY_DELAY = 1000;

export const STORAGE_KEYS = {
  AUTH: 'auth-storage',
  THEME: 'theme',
  LANGUAGE: 'stockflow-language',
} as const;

export const ROUTES = {
  LOGIN: '/',
  DASHBOARD: '/admin/dashboard',
  INBOUND: '/admin/inbound',
  PUTAWAY: '/admin/putaway',
  TRANSFER: '/admin/transfer',
  INBOUND_RECEIPT: (id: number, warehouseId: number) =>
    `/admin/inbound/receipts/${id}?warehouseId=${warehouseId}`,
  OPENING_STOCK: '/admin/opening-stock',
  OUTBOUND: '/admin/outbound',
  RETURNS: '/admin/returns',
  CYCLE_COUNTS: '/admin/cycle-counts',
  INVENTORY: '/admin/inventory',
  LOCATIONS: '/admin/locations',
  LEDGER: '/admin/ledger',
  REPORTS: '/admin/reports',
  MASTER_DATA: '/admin/master-data',
  SUPPLIERS: '/admin/suppliers',
  USERS: '/admin/users',
  PERMISSIONS: '/admin/permissions',
} as const;

export const DEFAULT_PAGINATION = {
  MAX_PAGE: 21_474_836,
  PAGE: 1,
  PAGE_SIZE: 10,
  MAX_PAGE_SIZE: 20,
} as const;

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
} as const;

export const PAGE_SIZE_OPTIONS = [10, 20] as const;
export const LOCALE = { VI: 'vi-VN' } as const;
export const CURRENCY = { VND: 'VND' } as const;
export const DATE_CONSTANTS = {
  MILLISECONDS_PER_DAY: 86_400_000,
  NEAR_EXPIRY_DAYS: 30,
  UTC: 'UTC',
} as const;
export const SESSION_NOTICE_KEY = 'stockflow:session-expired-notice';
export const SESSION_EXPIRED_MESSAGE = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
