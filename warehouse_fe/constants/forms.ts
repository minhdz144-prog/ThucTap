import { RECORD_STATUS, SKU_STATUS } from './status';
import { BARCODE_TYPE } from './domain';
export const EMPTY_SKU = {
  skuCode: '',
  name: '',
  imageUrl: '',
  categoryId: '',
  uomId: '',
  units: [] as Array<{ uomId: string; factorToBase: string; isActive: boolean }>,
  status: SKU_STATUS.ACTIVE,
  shelfLife: '',
  weightPerBaseUnit: '',
  volumePerBaseUnit: '',
  isLotTracked: true,
  isExpiryTracked: true,
};
export const EMPTY_BARCODE = {
  skuId: '',
  uomId: '',
  barcode: '',
  barcodeType: BARCODE_TYPE.EAN13,
  isPrimary: true,
};
export const EMPTY_SUPPLIER = {
  code: '',
  name: '',
  taxCode: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  address: '',
  status: RECORD_STATUS.ACTIVE,
};
export const EMPTY_LINK = {
  skuId: '',
  supplierSkuCode: '',
  purchasePrice: '',
  isPreferred: false,
};
export const EMPTY_PRICE = {
  skuId: '',
  supplierId: '',
  supplierSkuCode: '',
  purchasePrice: '',
  isPreferred: false,
  status: RECORD_STATUS.ACTIVE,
};
export const EMPTY_USER = {
  name: '',
  email: '',
  password: '',
  role: '',
  warehouseId: '',
};
export const EMPTY_ASSIGNMENT = { role: '', warehouseId: '' };
export const EMPTY_ROLE = {
  code: '',
  name: '',
  description: '',
  isActive: true,
  permissionCodes: [] as string[],
};
