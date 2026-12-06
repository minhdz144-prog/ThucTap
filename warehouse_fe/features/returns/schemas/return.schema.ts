import { RETURN_DISPOSITION } from '@/constants';
import { z } from 'zod';
const id = z.number().int().positive().refine(Number.isSafeInteger);
const quantity = z
  .number()
  .positive()
  .refine(
    (n) => Number.isFinite(n) && n < 1e14 && /^\d+(\.\d{1,4})?$/.test(String(n)),
    'Số lượng phải dương và tối đa 4 chữ số thập phân.'
  );
export const receiveReturnSchema = z.object({
  warehouseId: id,
  returnNo: z.string().trim().min(1).max(100),
  originalOrderNo: z.string().trim().min(1).max(100),
  returnReason: z.string().trim().min(1, 'Nhập lý do trả hàng.').max(2000),
  note: z.string().max(4000).optional(),
  items: z
    .array(
      z.object({
        orderLineId: z.string().regex(/^[1-9]\d*$/),
        skuId: id,
        lotId: id.optional(),
        returnedQuantity: quantity,
        disposition: z.enum(RETURN_DISPOSITION),
        targetLocationId: id,
      })
    )
    .min(1, 'Chọn ít nhất một dòng hàng trả.'),
});
export const returnQcSchema = z.object({
  warehouseId: id,
  operationNo: z.string().trim().min(1).max(100),
  note: z.string().max(4000).optional(),
  items: z
    .array(
      z.object({
        receiptEntryId: z.string().regex(/^[1-9]\d*$/),
        quantity,
        disposition: z.enum([RETURN_DISPOSITION.RESTOCK, RETURN_DISPOSITION.DAMAGED]),
        targetLocationId: id,
      })
    )
    .min(1),
});
export const returnReverseSchema = z.object({
  warehouseId: id,
  operationNo: z.string().trim().min(1).max(100),
  reason: z.string().trim().min(1, 'Nhập lý do.').max(2000),
});
export const returnDestroySchema = returnReverseSchema.extend({
  items: z.array(z.object({ stockEntryId: z.string().regex(/^[1-9]\d*$/), quantity })).min(1),
});
