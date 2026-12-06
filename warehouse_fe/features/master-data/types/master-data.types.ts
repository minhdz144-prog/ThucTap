import { type SkuStatus, type RecordStatus } from '@/constants';

export interface Category {
  id: number;
  code: string;
  name: string;
  description: string | null;
  status: RecordStatus;
}

export interface Uom {
  id: number;
  name: string;
  code: string;
  uomType: string;
  decimalScale: number;
  isActive: boolean;
}

export interface CategoryPayload {
  code: string;
  name: string;
  description?: string;
}

export interface UomPayload {
  code: string;
  name: string;
  uomType: string;
  decimalScale: number;
}

export interface SkuBarcode {
  id: number;
  skuUomId: number;
  barcode: string;
  barcodeType: string;
  isPrimary: boolean;
  isActive?: boolean;
}

export interface Sku {
  id: number;
  skuCode: string;
  name: string;
  imageUrl: string | null;
  categoryId: number | null;
  category: Category | null;
  status: SkuStatus;
  isLotTracked: boolean;
  isExpiryTracked: boolean;
  defaultShelfLifeDays: number | null;
  weightPerBaseUnit?: number | null;
  volumePerBaseUnit?: number | null;
  barcodes?: SkuBarcode[];
  units?: SkuUnit[];
}

export interface SkuUnit {
  id: number;
  uomId: number;
  code: string;
  name: string;
  isBase: boolean;
  conversionType: string;
  factorToBase: number | null;
  isActive: boolean;
}

export interface SkuPayload {
  skuCode: string;
  name: string;
  imageUrl?: string | null;
  categoryId?: number;
  status: Sku['status'];
  isLotTracked: boolean;
  isExpiryTracked: boolean;
  defaultShelfLifeDays?: number;
  weightPerBaseUnit?: number | null;
  volumePerBaseUnit?: number | null;
  uomId?: number;
  units?: Array<{ uomId: number; factorToBase: number; isActive: boolean }>;
}

export interface BarcodePayload {
  skuUomId: number;
  barcode: string;
  barcodeType: string;
  isPrimary: boolean;
}

export interface BarcodeTarget {
  skuId: number;
  skuCode: string;
  skuName: string;
  units: Array<{
    skuUomId: number;
    uomId: number;
    uomCode: string;
    uomName: string;
    isBase: boolean;
  }>;
}
