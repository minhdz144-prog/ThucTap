export const BARCODE_FORMAT = {
  EAN13: 'EAN13',
  CODE128: 'CODE128',
  QR: 'QR',
} as const;
export type BarcodeFormat =
  (typeof BARCODE_FORMAT)[keyof typeof BARCODE_FORMAT];
export const UOM_TYPE = {
  WEIGHT: 'WEIGHT',
  PACK: 'PACK',
  VOLUME: 'VOLUME',
  COUNT: 'COUNT',
} as const;
export const UOM_CODE = { KG: 'KG', G: 'G' } as const;
export const WEIGHT_MODE = { FIXED: 'FIXED' } as const;
export const SCAN_MATCH_TYPE = {
  SKU_BARCODE: 'SKU_BARCODE',
  SKU_CODE: 'SKU_CODE',
  LOCATION_BIN: 'LOCATION_BIN',
} as const;
