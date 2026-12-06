import type { ValueOf } from './types';
export const LOCATION_TYPE = {
  ZONE: 'ZONE',
  AISLE: 'AISLE',
  RACK: 'RACK',
  BIN: 'BIN',
} as const;
export type LocationType = ValueOf<typeof LOCATION_TYPE>;
export const LOCATION_PURPOSE = {
  RECV: 'RECV',
  STORAGE: 'STORAGE',
  STAGING: 'STAGING',
  QC: 'QC',
  DAMAGED: 'DAMAGED',
  NEAR_EXPIRY: 'NEAR_EXPIRY',
  EXPIRED: 'EXPIRED',
} as const;
export type LocationPurpose = ValueOf<typeof LOCATION_PURPOSE>;
export const BARCODE_TYPE = {
  EAN13: 'EAN13',
  CODE128: 'CODE128',
  QR: 'QR',
} as const;
export type BarcodeType = ValueOf<typeof BARCODE_TYPE>;
export const UOM_TYPE = {
  WEIGHT: 'WEIGHT',
  VOLUME: 'VOLUME',
  COUNT: 'COUNT',
  PACK: 'PACK',
} as const;
export type UomType = ValueOf<typeof UOM_TYPE>;
export const SHORTAGE_ACTION = {
  SHORT_SHIP: 'SHORT_SHIP',
  SUBSTITUTION: 'SUBSTITUTION',
  BACKORDER: 'BACKORDER',
} as const;
export type ShortageAction = ValueOf<typeof SHORTAGE_ACTION>;
export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  [LOCATION_TYPE.ZONE]: 'Khu',
  [LOCATION_TYPE.AISLE]: 'Dãy',
  [LOCATION_TYPE.RACK]: 'Kệ',
  [LOCATION_TYPE.BIN]: 'Ô kệ',
};
export const LOCATION_PURPOSE_LABELS: Record<LocationPurpose, string> = {
  [LOCATION_PURPOSE.RECV]: 'Tiếp nhận',
  [LOCATION_PURPOSE.STORAGE]: 'Lưu trữ',
  [LOCATION_PURPOSE.STAGING]: 'Khu chờ giao hàng',
  [LOCATION_PURPOSE.QC]: 'Khu chờ kiểm tra chất lượng',
  [LOCATION_PURPOSE.DAMAGED]: 'Khu hàng dập nát / phế phẩm',
  [LOCATION_PURPOSE.NEAR_EXPIRY]: 'Cận hạn sử dụng',
  [LOCATION_PURPOSE.EXPIRED]: 'Hết hạn / chờ tiêu hủy',
};
export const LOCATION_CHILD_TYPE: Record<
  Exclude<LocationType, typeof LOCATION_TYPE.BIN>,
  LocationType
> = {
  [LOCATION_TYPE.ZONE]: LOCATION_TYPE.AISLE,
  [LOCATION_TYPE.AISLE]: LOCATION_TYPE.RACK,
  [LOCATION_TYPE.RACK]: LOCATION_TYPE.BIN,
};
export const WORKFLOW_KIND = { PUTAWAY: 'putaway', TRANSFER: 'transfer' } as const;
export type WorkflowKind = ValueOf<typeof WORKFLOW_KIND>;
export const CATALOG_KIND = { CATEGORY: 'category', UOM: 'uom' } as const;
export type CatalogKind = ValueOf<typeof CATALOG_KIND>;
export const MASTER_DATA_TAB = { SKU: 'sku', ...CATALOG_KIND } as const;
export type MasterDataTab = ValueOf<typeof MASTER_DATA_TAB>;
export const USERS_VIEW = { USERS: 'users', PERMISSIONS: 'permissions' } as const;
export type UsersView = ValueOf<typeof USERS_VIEW>;
export const SUPPLIERS_TAB = { SUPPLIERS: 'suppliers', PRICES: 'prices' } as const;
export type SuppliersTab = ValueOf<typeof SUPPLIERS_TAB>;
export const WAREHOUSE_EDITOR_KIND = { WAREHOUSE: 'warehouse', LOCATION: 'location' } as const;
export const FILTER_VALUE = { ALL: 'all', ALL_STATUSES: 'ALL', ANY: '' } as const;
export const FILTER_LABEL = {
  ALL_CATEGORIES: 'Tất cả danh mục',
  ALL_LEVELS: 'Tất cả cấp',
  ALL_STATUSES: 'Tất cả trạng thái',
  ALL: 'Tất cả',
} as const;
export const PERMISSION_QUERY_KEY = { SEARCH: 'search', ACCESS: 'access' } as const;
