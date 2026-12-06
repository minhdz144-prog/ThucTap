import { z } from 'zod';

export const categoryFormSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã phân loại.'),
  name: z.string().trim().min(1, 'Nhập tên phân loại.'),
  description: z.string().trim(),
});

export const uomFormSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã đơn vị tính.'),
  name: z.string().trim().min(1, 'Nhập tên đơn vị tính.'),
  uomType: z.string().trim().min(1, 'Nhập loại đơn vị tính.'),
  decimalScale: z.coerce.number<number>().int('Số chữ số phải là số nguyên.').min(0),
});

export type CategoryForm = z.input<typeof categoryFormSchema>;
export type UomForm = z.input<typeof uomFormSchema>;
