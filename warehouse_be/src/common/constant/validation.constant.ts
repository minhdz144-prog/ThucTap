export const VALIDATION_PATTERN = {
  POSITIVE_INTEGER: /^[1-9]\d*$/,
  NON_NEGATIVE_DECIMAL: /^\d{1,14}(\.\d{1,4})?$/,
  SIGNED_DECIMAL: /^-?\d{1,14}(\.\d{1,4})?$/,
  ROLE_CODE: /^[A-Z][A-Z0-9_]*$/,
  DATE_ONLY: /^\d{4}-\d{2}-\d{2}$/,
  NON_WHITESPACE: /\S/,
  EAN13: /^\d{13}$/,
  PRINTABLE_ASCII: /^[\x20-\x7E]+$/,
  EXCEL_EXTENSION: /\.xlsx$/i,
} as const;

export const DECIMAL_LIMIT = {
  SCALE: 4,
  FACTOR_SCALE: 6,
  DIMENSION_SCALE: 6,
  SCALE_FACTOR: 10_000,
  ABS_EXCLUSIVE_MAX: '100000000000000',
  COUNT_MAX: 99_999_999_999_999,
  UNSIGNED_TEXT_LENGTH: 19,
  SIGNED_TEXT_LENGTH: 20,
} as const;
export const FIELD_LENGTH = {
  CODE: 100,
  ROLE_CODE: 50,
  NAME: 100,
  FULL_NAME: 150,
  EMAIL: 255,
  PHONE: 50,
  GENDER: 10,
  STATUS: 20,
  DESCRIPTION: 2000,
  NOTE: 4000,
  IMAGE_URL: 2048,
  AVATAR_URL: 500,
  USERNAME: 50,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 72,
  SHORT_NOTE: 2000,
  SHIPPING_LABEL: 500,
  CUSTOMER_NAME: 200,
  NAME_MIN: 2,
} as const;
export const PAGINATION = {
  FIRST_PAGE: 1,
  DEFAULT_PAGE_SIZE: 20,
  LEGACY_PAGE_SIZE: 10,
  MAX_PAGE_SIZE: 100,
  MAX_PAGE: 21_474_836, // Keep (page - 1) * max page size within Prisma Int.
} as const;
export const OPENING_STOCK_IMPORT = {
  MAX_FILE_BYTES: 5 * 1024 * 1024,
  MAX_ROWS: 5000,
  REQUIRED_COLUMNS: ['skuCode', 'quantity'],
} as const;
