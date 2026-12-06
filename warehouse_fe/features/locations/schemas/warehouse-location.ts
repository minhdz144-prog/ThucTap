import { LOCATION_PURPOSE } from '@/constants';

import { z } from 'zod';

export const warehouseFormSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã kho.'),
  name: z.string().trim().min(1, 'Nhập tên kho.'),
  address: z.string().trim(),
});

export const locationFormSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã vị trí.'),
  purpose: z.enum(LOCATION_PURPOSE),
  maxWeight: z.string(),
  maxVolume: z.string(),
  isPickable: z.boolean(),
  canPutaway: z.boolean().default(true),
  canStore: z.boolean().default(true),
});

export type WarehouseForm = z.infer<typeof warehouseFormSchema>;
export type LocationForm = z.infer<typeof locationFormSchema>;
