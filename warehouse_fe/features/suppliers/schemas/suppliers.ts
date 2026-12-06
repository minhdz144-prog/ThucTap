import {
  EMPTY_SUPPLIER as DEFAULT_EMPTY_SUPPLIER,
  EMPTY_LINK as DEFAULT_EMPTY_LINK,
  EMPTY_PRICE as DEFAULT_EMPTY_PRICE,
  RECORD_STATUS,
} from '@/constants';

import { z } from 'zod';

export const supplierSchema = z.object({
  code: z.string().trim().min(1, 'Mã nhà cung cấp là bắt buộc.'),
  name: z.string().trim().min(1, 'Tên nhà cung cấp là bắt buộc.'),
  taxCode: z.string().trim(),
  contactName: z.string().trim(),
  contactEmail: z.union([z.literal(''), z.string().trim().email('Email chưa hợp lệ.')]),
  contactPhone: z.string().trim(),
  address: z.string().trim(),
  status: z.enum(RECORD_STATUS),
});
export const linkSchema = z.object({
  skuId: z.string().min(1, 'Chọn SKU cần liên kết.'),
  supplierSkuCode: z.string().trim(),
  purchasePrice: z.string().min(1, 'Giá nhập là bắt buộc.'),
  isPreferred: z.boolean(),
});
export const priceSchema = z.object({
  skuId: z.string().min(1, 'Chọn SKU.'),
  supplierId: z.string().min(1, 'Chọn nhà cung cấp.'),
  supplierSkuCode: z.string().trim(),
  purchasePrice: z.string().min(1, 'Giá nhập là bắt buộc.'),
  isPreferred: z.boolean(),
  status: z.enum(RECORD_STATUS),
});
export type SupplierForm = z.infer<typeof supplierSchema>;
export type LinkForm = z.infer<typeof linkSchema>;
export type PriceForm = z.infer<typeof priceSchema>;

export const EMPTY_SUPPLIER: SupplierForm = DEFAULT_EMPTY_SUPPLIER;
export const EMPTY_LINK: LinkForm = DEFAULT_EMPTY_LINK;
export const EMPTY_PRICE: PriceForm = DEFAULT_EMPTY_PRICE;
