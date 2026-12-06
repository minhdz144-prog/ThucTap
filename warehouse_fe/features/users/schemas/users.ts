import {
  EMPTY_USER as DEFAULT_EMPTY_USER,
  EMPTY_ASSIGNMENT as DEFAULT_EMPTY_ASSIGNMENT,
  EMPTY_ROLE as DEFAULT_EMPTY_ROLE,
} from '@/constants';

import { z } from 'zod';

export const userSchema = z.object({
  name: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự.'),
  email: z.string().trim().email('Email chưa hợp lệ.'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự.'),
  role: z.string().min(1, 'Chọn vai trò.'),
  warehouseId: z.string(),
});
export const assignmentSchema = z.object({
  role: z.string().min(1, 'Chọn vai trò.'),
  warehouseId: z.string(),
});
export const roleFormSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Nhập mã vai trò.')
    .max(50, 'Mã vai trò tối đa 50 ký tự.')
    .regex(
      /^[A-Z][A-Z0-9_]*$/,
      'Mã vai trò phải bắt đầu bằng chữ và chỉ gồm chữ, số, dấu gạch dưới.'
    ),
  name: z.string().trim().min(2, 'Tên vai trò tối thiểu 2 ký tự.').max(100),
  description: z.string().trim().max(2000, 'Mô tả tối đa 2000 ký tự.'),
  isActive: z.boolean(),
  permissionCodes: z.array(z.string()).refine((codes) => new Set(codes).size === codes.length),
});
export type UserForm = z.infer<typeof userSchema>;
export type AssignmentForm = z.infer<typeof assignmentSchema>;
export type RoleForm = z.infer<typeof roleFormSchema>;
export const EMPTY_USER: UserForm = DEFAULT_EMPTY_USER;
export const EMPTY_ASSIGNMENT: AssignmentForm = DEFAULT_EMPTY_ASSIGNMENT;
export const EMPTY_ROLE: RoleForm = DEFAULT_EMPTY_ROLE;
