import { isFutureTimestamp } from '@/lib/date-time';
import { decimalText, positiveQuantityText, legacyDecimalNumber } from '@/lib/numeric-contract';
import { z } from 'zod';
const decimal = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,4})?$/, 'Nhập số có tối đa 4 chữ số thập phân.')
  .transform((value, ctx) => {
    try {
      return legacyDecimalNumber(value);
    } catch (e) {
      ctx.addIssue({ code: 'custom', message: (e as Error).message });
      return z.NEVER;
    }
  })
  .refine(Number.isFinite, 'Số không hợp lệ.');
export const quantitySchema = decimal.refine(
  (n) => n > 0 && n < 1e14,
  'Số lượng phải lớn hơn 0 và nhỏ hơn 100 nghìn tỷ.'
);
export const priceSchema = decimal.refine((n) => n >= 0 && n < 1e14, 'Giá không hợp lệ.');
const exactPrice = z
  .string()
  .trim()
  .transform((value, ctx) => {
    try {
      const exact = decimalText(value);
      if (exact.startsWith('-')) throw new Error('Giá không âm.');
      return exact;
    } catch (e) {
      ctx.addIssue({ code: 'custom', message: (e as Error).message });
      return z.NEVER;
    }
  });
const exactQuantity = z
  .string()
  .trim()
  .transform((value, ctx) => {
    try {
      return positiveQuantityText(value);
    } catch (e) {
      ctx.addIssue({ code: 'custom', message: (e as Error).message });
      return z.NEVER;
    }
  });
// Blank customer choices mean two days; explicit zero must remain zero.
export const customerShelfLifeDays = z.preprocess(
  (value) =>
    value === undefined || value === null || (typeof value === 'string' && !value.trim())
      ? 2
      : value,
  z.coerce
    .number()
    .int('Nhập số ngày nguyên.')
    .min(0, 'Số ngày còn hạn từ 0 đến 365.')
    .max(365, 'Số ngày còn hạn từ 0 đến 365.')
);
export const outboundScheduleSchema = z
  .object({
    deliveryDate: z
      .string()
      .refine(
        (value) => !value || Number.isFinite(new Date(value).getTime()),
        'Ngày giao không hợp lệ.'
      )
      .refine(
        (value) => isFutureTimestamp(value),
        'Ngày giao dự kiến phải từ thời điểm hiện tại trở đi.'
      ),
    pickingDueAt: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.pickingDueAt &&
      (!value.deliveryDate ||
        !isFutureTimestamp(value.pickingDueAt) ||
        new Date(value.pickingDueAt) > new Date(value.deliveryDate))
    )
      ctx.addIssue({
        code: 'custom',
        path: ['pickingDueAt'],
        message: 'Hạn soạn phải ở tương lai và không sau giờ giao hàng.',
      });
  });
export const outboundDraftSchema = z
  .object({
    pickingDueAt: z.string().optional(),
    orderNo: z.string().trim().min(1, 'Nhập mã đơn.').max(100),
    customerName: z.string().trim().min(1, 'Nhập khách hàng.').max(200),
    customerPhone: z.string().trim().max(50),
    shippingAddress: z.string().trim().min(1, 'Nhập địa chỉ giao.').max(2000),
    deliveryDate: outboundScheduleSchema.shape.deliveryDate,
    minimumShelfLifeDays: customerShelfLifeDays,
    note: z.string().trim().max(2000),
    items: z
      .array(
        z.object({
          skuId: z
            .string()
            .regex(/^[1-9]\d*$/, 'Chọn SKU.')
            .transform(Number)
            .refine(Number.isSafeInteger),
          quantity: exactQuantity,
          unitPrice: exactPrice,
          minimumShelfLifeDays: customerShelfLifeDays,
          uomId: z.number().int().positive().optional(),
        })
      )
      .min(1, 'Thêm ít nhất một mặt hàng.'),
  })
  .superRefine((value, ctx) => {
    const schedule = outboundScheduleSchema.safeParse(value);
    if (!schedule.success) {
      for (const issue of schedule.error.issues) {
        if (issue.path[0] === 'pickingDueAt')
          ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
      }
    }
  });
