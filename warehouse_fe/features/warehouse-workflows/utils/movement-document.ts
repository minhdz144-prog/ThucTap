import { z } from 'zod';
import { MOVEMENT_STATUS } from '@/constants';
import { quantitySchema } from '@/features/outbound/schemas/outbound.schema';
import type { MovementDocument } from '../types/warehouse-workflow.types';
const id = z.coerce.number().int().positive().refine(Number.isSafeInteger);
export const movementDocumentSchema = z.object({
  warehouseId: id,
  destinationWarehouseId: id.optional(),
  taskNo: z.string().trim().min(1, 'Nhập mã phiếu.').max(100),
  receiptId: id.optional(),
  note: z.string().trim().max(2000).optional(),
  items: z
    .array(
      z
        .object({
          skuId: id,
          fromLocationId: id,
          toLocationId: id,
          quantity: quantitySchema,
          lotId: id.optional(),
          lotNo: z.string().trim().max(100).optional(),
          uomId: id.optional(),
        })
        .refine((i) => i.fromLocationId !== i.toLocationId, 'Vị trí nguồn và đích phải khác nhau.')
    )
    .min(1),
});
export function movementCanAct(status: string, action: 'edit' | 'start' | 'cancel' | 'confirm') {
  return action === 'edit' || action === 'start'
    ? status === MOVEMENT_STATUS.REQUESTED
    : status === MOVEMENT_STATUS.REQUESTED || status === MOVEMENT_STATUS.IN_PROGRESS;
}
export function movementDraft(document: MovementDocument) {
  return document.items.map((i, index) => ({
    key: index + 1,
    skuId: String(i.skuId),
    fromLocationId: String(i.fromLocationId),
    toLocationId: String(i.toLocationId),
    quantity: String(i.requestedQuantity),
    lotId: i.lotId ? String(i.lotId) : '',
    lotNo: i.lot?.lotNo ?? '',
    uomId: i.uomId ? String(i.uomId) : '',
  }));
}
