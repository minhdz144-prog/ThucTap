'use client';

import { PERMISSION, ACTION_OUTCOME, PICK_TASK_STATUS } from '@/constants';

import { useRef, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import type { OutboundOrder, ConfirmPickPayload } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { outboundService } from '../services/outbound.service';
import { liveAllocations, pickPayload, stagingId } from '../utils/outbound.utils';
import type { AssignmentDetails } from '@/features/operations/types/assignment.types';
export function useOutboundPicking(
  order: OutboundOrder,
  staging: WarehouseLocation[],
  actions: ReturnType<typeof useOutboundAction>,
  approval: { data?: AssignmentDetails; loading: boolean }
) {
  const { can, user } = useWmsSession();
  const [location, setLocation] = useState(String(stagingId(order) ?? ''));
  const [values, setValues] = useState<Record<string, string>>({});
  const [retry, setRetry] = useState(false);
  const submission = useRef<ConfirmPickPayload | null>(null);
  const rows = liveAllocations(order).sort(
    (a, b) =>
      (order.pickTask?.items.find((i) => i.allocationId === a.id)?.sequence ?? 0) -
      (order.pickTask?.items.find((i) => i.allocationId === b.id)?.sequence ?? 0)
  );
  async function confirm() {
    if (!approvedForMe) return;
    try {
      const payload =
        submission.current ??
        pickPayload(
          order,
          staging.find((l) => String(l.id) === location),
          values,
          crypto.randomUUID()
        );
      submission.current = payload;
      const outcome = await actions.run(
        PERMISSION.OUTBOUND.PICK,
        'Đã ghi nhận số lượng soạn.',
        () => outboundService.confirmPick(payload),
        true
      );
      if (outcome === ACTION_OUTCOME.SAVED || outcome === ACTION_OUTCOME.REJECTED) {
        submission.current = null;
        setRetry(false);
        if (outcome === ACTION_OUTCOME.SAVED) setValues({});
      } else if (outcome === ACTION_OUTCOME.UNKNOWN) setRetry(true);
    } catch (e) {
      actions.validationError(e);
    }
  }
  const approvedForMe =
    !approval.loading &&
    approval.data?.assignment?.status === 'APPROVED' &&
    Number(approval.data.assignment.assignedTo) === Number(user.id) &&
    approval.data.pickingConflicts.length === 0;
  const active =
    order.pickTask?.status === PICK_TASK_STATUS.IN_PROGRESS &&
    can(PERMISSION.OUTBOUND.PICK) &&
    approvedForMe;

  const createTask = () =>
    actions.run(PERMISSION.OUTBOUND.PICK, 'Đã tạo phiếu soạn.', () =>
      outboundService.createPickTask({ warehouseId: order.warehouseId, orderNo: order.orderNo })
    );
  const start = () =>
    order.pickTask && approvedForMe
      ? actions.run(PERMISSION.OUTBOUND.PICK, 'Đã bắt đầu soạn.', () =>
          outboundService.startPick(order.pickTask!.id, order.warehouseId)
        )
      : Promise.resolve(ACTION_OUTCOME.BLOCKED);
  return {
    can,
    location,
    setLocation,
    values,
    setValues,
    retry,
    rows,
    active,
    approvedForMe,
    confirm,
    createTask,
    start,
  };
}
