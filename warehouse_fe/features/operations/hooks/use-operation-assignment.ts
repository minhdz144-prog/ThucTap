'use client';
import { useCallback, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useOutboundAction } from '@/hooks/use-warehouse-action';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { assignmentView } from '../utils/assignment-view';
import { PERMISSION } from '@/constants';
import { assignmentService } from '../services/assignment.service';
import type { DocumentType } from '../types/assignment.types';
export function useOperationAssignment(
  type: DocumentType,
  id: number,
  warehouseId: number,
  revision = ''
) {
  const { user, can } = useWmsSession();
  const [selection, setSelection] = useState('');
  const fetcher = useCallback(
    () => assignmentService.detail(type, id, warehouseId),
    [type, id, warehouseId]
  );
  const resource = useScopedResource(
    `${user.id}:${warehouseId}:${type}:${id}:assignment:${revision}`,
    can(PERMISSION.OPERATION.READ),
    fetcher
  );
  const action = useOutboundAction(warehouseId, resource.reload);
  const view = assignmentView(type, resource.data, user.id, can);
  const validSelection = view.candidates.some((candidate) => candidate.value === selection)
    ? selection
    : '';
  const confirm = useConfirmDialog();
  const requestReview = async (approve: boolean) => {
    if (view.selfReview || action.busy) return;
    if (
      await confirm(approve ? 'Duyệt phân công?' : 'Từ chối phân công?', {
        description: view.reviewDescription,
        destructive: !approve,
      })
    ) {
      await action.run(
        PERMISSION.OPERATION.APPROVE,
        approve ? 'Đã duyệt phân công.' : 'Đã từ chối phân công.',
        () => assignmentService.review(type, id, warehouseId, approve)
      );
    }
  };
  return {
    view,
    requestReview,
    resource,
    action,
    can,
    user,
    selection: validSelection,
    setSelection,
    onCandidatesOpen: (open: boolean) => {
      if (open && !action.busy) void resource.refresh();
    },
    assign: () => {
      if (!view.canAssign) {
        action.validationError(
          new Error('Chỉ quản lý có quyền tại kho được giao phiếu cho người khác.')
        );
        return Promise.resolve();
      }
      if (!validSelection || resource.error) {
        action.validationError(new Error('Chọn nhân viên đang có quyền tại kho này.'));
        return Promise.resolve();
      }
      return action.run(PERMISSION.OPERATION.ASSIGN, 'Đã giao phiếu; chờ quản lý duyệt.', () =>
        assignmentService.assign(type, id, warehouseId, Number(validSelection))
      );
    },
    review: (approve: boolean) =>
      action.run(
        PERMISSION.OPERATION.APPROVE,
        approve ? 'Đã duyệt phân công.' : 'Đã từ chối phân công.',
        () => assignmentService.review(type, id, warehouseId, approve)
      ),
  };
}
