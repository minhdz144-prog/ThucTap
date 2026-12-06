import {
  EMPTY_SKU as DEFAULT_EMPTY_SKU,
  EMPTY_BARCODE as DEFAULT_EMPTY_BARCODE,
  SKU_STATUS,
  BARCODE_TYPE,
  type BarcodeType,
} from '@/constants';

import { skuImageUrlSchema } from '@/features/master-data/schemas/sku-image';
import { z } from 'zod';

const dimensionSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      value === '' ||
      (/^\d{1,12}(\.\d{1,6})?$/.test(value) && Number(value) > 0 && Number(value) < 1e12),
    'Thông số sức chứa phải lớn hơn 0 và có tối đa 6 chữ số thập phân.'
  )
  .default('');

export const skuSchema = z.object({
  skuCode: z.string().trim().min(1, 'Mã SKU là bắt buộc.'),
  name: z.string().trim().min(1, 'Tên SKU là bắt buộc.'),
  imageUrl: z.union([z.literal(''), skuImageUrlSchema]),
  categoryId: z.string(),
  uomId: z.string(),
  units: z
    .array(
      z.object({
        uomId: z.string().min(1, 'Chọn đơn vị quy đổi.'),
        factorToBase: z
          .string()
          .trim()
          .refine(
            (value) =>
              /^\d{1,12}(\.\d{1,6})?$/.test(value) && Number(value) > 0 && Number(value) < 1e12,
            'Hệ số phải lớn hơn 0 và có tối đa 6 chữ số thập phân.'
          ),
        isActive: z.boolean(),
      })
    )
    .max(50)
    .default([])
    .superRefine((units, context) => {
      const seen = new Set<string>();
      units.forEach((unit, index) => {
        if (seen.has(unit.uomId))
          context.addIssue({
            code: 'custom',
            path: [index, 'uomId'],
            message: 'Mỗi đơn vị chỉ được cấu hình một lần.',
          });
        seen.add(unit.uomId);
      });
    }),
  status: z.enum(SKU_STATUS),
  shelfLife: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || (/^\d+$/.test(value) && Number(value) > 0),
      'Hạn bảo quản phải là số nguyên lớn hơn 0.'
    ),
  weightPerBaseUnit: dimensionSchema,
  volumePerBaseUnit: dimensionSchema,
  isLotTracked: z.boolean(),
  isExpiryTracked: z.boolean(),
});

export type { BarcodeType } from '@/constants';

export function getBarcodeFormatError(value: string, type: BarcodeType): string | null {
  const barcode = value.trim();
  if (!barcode || barcode.length > 100) return 'Mã vạch phải có từ 1 đến 100 ký tự.';
  if (type === BARCODE_TYPE.EAN13) {
    if (!/^\d{13}$/.test(barcode)) return 'EAN13 phải gồm đúng 13 chữ số.';
    const sum = [...barcode.slice(0, 12)].reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0
    );
    if ((10 - (sum % 10)) % 10 !== Number(barcode[12])) {
      return 'Số kiểm tra của EAN13 không hợp lệ.';
    }
  }
  if (type === BARCODE_TYPE.CODE128 && !/^[\x20-\x7E]+$/.test(barcode)) {
    return 'CODE128 chỉ nhận ký tự ASCII có thể in (chữ, số và ký hiệu).';
  }
  if (
    type === BARCODE_TYPE.QR &&
    [...barcode].some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    })
  ) {
    return 'QR không nhận ký tự điều khiển hoặc xuống dòng.';
  }
  return null;
}

export const barcodeSchema = z
  .object({
    skuId: z.string().min(1, 'Chọn SKU.'),
    uomId: z.string().min(1, 'Chọn đơn vị tính.'),
    barcode: z.string().trim(),
    barcodeType: z.enum(BARCODE_TYPE),
    isPrimary: z.boolean(),
  })
  .superRefine((value, context) => {
    const message = getBarcodeFormatError(value.barcode, value.barcodeType);
    if (message) context.addIssue({ code: 'custom', path: ['barcode'], message });
  });

export type SkuForm = z.infer<typeof skuSchema>;
export type BarcodeForm = z.infer<typeof barcodeSchema>;

export const EMPTY_SKU: SkuForm = DEFAULT_EMPTY_SKU;
export const EMPTY_BARCODE: BarcodeForm = DEFAULT_EMPTY_BARCODE;
