import { stepValidation } from '@/lib/form-steps';
import { receiveReturnSchema } from './return.schema';
import { receivePayload } from '../utils/return.utils';
import type { ReturnQuota, ReturnLineDraft } from '../types/return.types';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
export function returnCreateSteps(f: {
  quota: { data?: ReturnQuota | null };
  catalogs: { locations: { data?: WarehouseLocation[] | null } };
  values: Record<string, ReturnLineDraft>;
  returnNo: string;
  reason: string;
  note: string;
  orderId: number | null;
  canCreate: boolean;
  action: { pending?: unknown };
}) {
  let itemsError: string | undefined;
  try {
    if (!f.quota.data || !f.catalogs.locations.data)
      throw new Error('Chọn đơn và đợi tải vị trí nhận hàng.');
    receivePayload(
      f.quota.data,
      f.values,
      f.catalogs.locations.data,
      'RET-preview',
      'Kiểm tra dòng trả',
      ''
    );
  } catch (error) {
    itemsError = error instanceof Error ? error.message : 'Kiểm tra số lượng và vị trí nhận hàng.';
  }
  const reasonValidation = receiveReturnSchema
    .pick({ returnNo: true, returnReason: true, note: true })
    .safeParse({
      returnNo: f.returnNo.trim() || 'RET-preview',
      returnReason: f.reason,
      note: f.note,
    });

  return f.action.pending
    ? undefined
    : [
        {
          title: 'Chọn đơn đã giao',
          valid: Boolean(
            f.orderId && f.quota.data && !f.quota.data.legacyUnlinkedCount && f.canCreate
          ),
          error: 'Chọn đơn đã giao và tải thông tin đơn trước khi tiếp tục.',
        },
        { title: 'Hàng trả & vị trí', valid: !itemsError, error: itemsError },
        {
          title: 'Lý do & kiểm tra',
          ...stepValidation(reasonValidation, ['returnNo', 'returnReason', 'note']),
        },
      ];
}
