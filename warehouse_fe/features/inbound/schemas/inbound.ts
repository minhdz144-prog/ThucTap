import { legacyDecimalNumber, legacyIdentifierNumber } from '@/lib/numeric-contract';
import { z } from 'zod';

const positiveId = z.string().refine((value) => {
  try {
    legacyIdentifierNumber(value);
    return true;
  } catch {
    return false;
  }
}, 'Vui lòng chọn ID hợp lệ trong giới hạn consumer hiện tại.');

export const grnDraftSchema = z.object({
  supplierId: positiveId,
  warehouseId: positiveId,
  receiptNo: z.string().trim().max(100),
  note: z.string().trim(),
  items: z
    .array(
      z
        .object({
          skuId: positiveId,
          uomId: positiveId,
          expectedQuantity: z.string().refine(
            (value) =>
              (() => {
                try {
                  return legacyDecimalNumber(value) > 0;
                } catch {
                  return false;
                }
              })(),
            'Số lượng phải dương và có tối đa 4 chữ số thập phân.'
          ),
          lotNo: z.string().trim().max(100, 'Mã lô tối đa 100 ký tự.'),
          manufacturedAt: z.string(),
          expiryDate: z.string(),
          note: z.string().trim(),
        })
        .refine(
          (item) =>
            !item.manufacturedAt || !item.expiryDate || item.expiryDate >= item.manufacturedAt,
          'Hạn sử dụng phải sau ngày sản xuất.'
        )
    )
    .min(1, 'Phiếu cần ít nhất một dòng hàng.'),
});
