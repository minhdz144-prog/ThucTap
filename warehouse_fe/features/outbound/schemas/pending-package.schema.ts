import { z } from 'zod';

export const pendingPackageSchema = z.object({
  warehouseId: z.number().int().positive(),
  orderNo: z.string().min(1).max(100),
  packageNo: z.string().min(1).max(100),
  values: z.record(z.string(), z.string().max(100)),
  weight: z.string().max(100),
  label: z.string().max(500),
});
export type PendingPackage = z.infer<typeof pendingPackageSchema>;
