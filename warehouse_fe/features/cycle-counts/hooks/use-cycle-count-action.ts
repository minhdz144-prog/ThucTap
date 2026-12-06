'use client';
import { COUNT_STATUS, PERMISSION, ACTION_OUTCOME } from '@/constants';
import { useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useOutboundAction } from '@/hooks/use-warehouse-action';
import { cycleCountService } from '../services/cycle-count.service';
import { countVarianceView } from '../utils/count-variance-view';
import { countPayload, canReviewCount } from '../utils/cycle-count.utils';
import type { CycleCount, CycleCountAction, CountItem } from '../types/cycle-count.types';
export function useCycleCountAction(count: CycleCount, onSaved: () => void | Promise<void>) {
  const { user, can } = useWmsSession();
  const action = useOutboundAction(Number(count.warehouseId), onSaved);
  const [values, setValues] = useState<Record<string, string>>({}),
    [kind, setKind] = useState<CycleCountAction | null>(null),
    [uncertain, setUncertain] = useState(false);
  async function submit() {
    if (!kind || uncertain || action.busy) return;
    const selected = kind;
    try {
      if ((selected === 'approve' || selected === 'reject') && !canReviewCount(count, user.id))
        throw new Error('Người tạo không được tự duyệt; đợt kiểm kê phải đang chờ duyệt.');
      if (selected === 'cancel' && count.status !== COUNT_STATUS.IN_PROGRESS)
        throw new Error('Chỉ hủy đợt kiểm kê đang thực hiện.');
      const payload = selected === 'submit' ? countPayload(count, values) : null;
      const result = await action.run(
        selected === 'approve' || selected === 'reject'
          ? PERMISSION.STOCK.APPROVE
          : PERMISSION.STOCK.ADJUST,
        'Đã cập nhật đợt kiểm kê.',
        () =>
          payload
            ? cycleCountService.submit(count.id, payload)
            : cycleCountService.action(
                count.id,
                selected as 'approve' | 'reject' | 'cancel',
                count.warehouseId
              ),
        true
      );
      if (result === ACTION_OUTCOME.UNKNOWN) setUncertain(true);
      if (result === ACTION_OUTCOME.SAVED) setKind(null);
    } catch (error) {
      action.validationError(error);
      setKind(null);
    }
  }
  const editable =
    count.status === COUNT_STATUS.IN_PROGRESS &&
    can(PERMISSION.STOCK.ADJUST) &&
    !action.busy &&
    !uncertain;
  const value = (item: CountItem) =>
    values[item.id] ?? (item.countedQuantity === null ? '' : String(item.countedQuantity));
  const variance = (item: CountItem) =>
    countVarianceView(
      editable ? value(item) : item.countedQuantity == null ? '' : String(item.countedQuantity),
      String(item.systemQuantity)
    );
  const reviewing = can(PERMISSION.STOCK.APPROVE) && canReviewCount(count, user.id) && !uncertain;
  const confirmationText =
    kind === 'approve'
      ? 'Hệ thống sẽ điều chỉnh tồn và ghi thẻ kho theo chênh lệch.'
      : kind === 'submit'
        ? 'Kết quả có chênh lệch sẽ chờ duyệt; không có chênh lệch sẽ hoàn tất và mở khóa.'
        : 'Thao tác sẽ kết thúc xử lý và giải phóng khóa vị trí.';
  return {
    action,
    values,
    setValues,
    kind,
    setKind,
    uncertain,
    submit,
    editable,
    reviewing,
    value,
    variance,
    confirmationText,
    changeCount: (item: CountItem, amount: string) =>
      setValues((old) => ({ ...old, [item.id]: amount })),
    matchSystem: (item: CountItem) =>
      setValues((old) => ({ ...old, [item.id]: String(item.systemQuantity) })),
  };
}
