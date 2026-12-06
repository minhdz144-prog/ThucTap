import { HttpStatus } from '@nestjs/common';
export { HttpStatus };
export const HTTP_METHOD = {
  GET: 'GET',
  POST: 'POST',
  PUT: 'PUT',
  DELETE: 'DELETE',
  PATCH: 'PATCH',
  OPTIONS: 'OPTIONS',
} as const;
export const PRISMA_ERROR = {
  UNIQUE_CONSTRAINT: 'P2002',
  FOREIGN_KEY_CONSTRAINT: 'P2003',
  RECORD_NOT_FOUND: 'P2025',
  TRANSACTION_CONFLICT: 'P2034',
} as const;
export const BUSINESS_TIME = {
  TIME_ZONE: 'Asia/Ho_Chi_Minh',
  UTC_OFFSET: '+07:00',
  DAY_MS: 86_400_000,
} as const;
export const API_CONFIG = {
  DEFAULT_PORT: 3069,
  PREFIX: 'api',
  DOCS_PATH: 'api-docs',
  LOG_LEVELS: ['error', 'warn', 'log'],
  CORS_METHODS: Object.values(HTTP_METHOD),
  CORS_HEADERS: ['Content-Type', 'Authorization', 'X-Warehouse-Id'],
} as const;
export const CLOUDINARY_CONFIG = {
  CLOUD_NAME_KEY: 'CLOUDINARY_CLOUD_NAME',
  API_KEY_KEY: 'CLOUDINARY_API_KEY',
  API_SECRET_KEY: 'CLOUDINARY_API_SECRET',
  DELIVERY_HOST: 'res.cloudinary.com',
  UPLOAD_FOLDER: 'images',
} as const;
export const RESPONSE_STATUS = { SUCCESS: 'success', ERROR: 'error' } as const;
export const SWAGGER_CONFIG = {
  SECURITY_SCHEME: 'access-token',
  TITLE: 'Mini-WMS - FreshLink Produce API',
  DESCRIPTION: 'API Documentation for Mini-WMS System',
  VERSION: '1.0',
  SITE_TITLE: 'Mini-WMS API Docs',
} as const;
export const QUERY_MODE = { INSENSITIVE: 'insensitive' } as const;
export const SORT_ORDER = { ASC: 'asc', DESC: 'desc' } as const;
export const WORKFLOW_ERROR_DESCRIPTIONS = {
  [HttpStatus.BAD_REQUEST]: 'Dữ liệu không hợp lệ',
  [HttpStatus.UNAUTHORIZED]: 'Chưa đăng nhập',
  [HttpStatus.FORBIDDEN]: 'Không có quyền trên nghiệp vụ hoặc kho',
  [HttpStatus.NOT_FOUND]: 'Chứng từ không tồn tại trong kho',
  [HttpStatus.CONFLICT]: 'Trạng thái, mã hoặc tồn kho xung đột',
} as const;
