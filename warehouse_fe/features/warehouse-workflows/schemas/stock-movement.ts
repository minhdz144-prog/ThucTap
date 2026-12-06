import { legacyDecimalNumber } from '@/lib/numeric-contract';
import { z } from 'zod';

const positiveId = z.coerce.number().int().positive().refine(Number.isSafeInteger);
export const putawaySuggestionSchema = z.object({
  warehouseId: positiveId,
  skuId: positiveId,
  quantity: z
    .union([z.string(), z.number()])
    .transform((value, ctx) => {
      try {
        return legacyDecimalNumber(value);
      } catch (error) {
        ctx.addIssue({ code: 'custom', message: (error as Error).message });
        return z.NEVER;
      }
    })
    .pipe(z.number().min(0.0001)),
});

export const stockMovementSchema = putawaySuggestionSchema
  .extend({
    fromLocationId: positiveId,
    toLocationId: positiveId,
    lotId: positiveId.optional(),
    lotNo: z.string().trim().max(100).optional(),
  })
  .refine((data) => data.fromLocationId !== data.toLocationId, {
    message: 'Vị trí nguồn và đích phải khác nhau.',
    path: ['toLocationId'],
  });
