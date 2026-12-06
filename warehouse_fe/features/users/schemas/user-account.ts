import { z } from 'zod';
export const userAccountSchema = z.object({
  name: z.string().trim().min(2, 'Tên cần ít nhất 2 ký tự.').max(150),
  email: z.string().trim().email('Email không hợp lệ.').max(255),
  phone: z.string().trim().max(50),
  password: z
    .string()
    .refine((v) => !v || v.length >= 8, 'Mật khẩu cần ít nhất 8 ký tự.')
    .max(72),
});
