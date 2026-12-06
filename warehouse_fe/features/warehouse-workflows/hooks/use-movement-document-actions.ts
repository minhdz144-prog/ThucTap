'use client';

import { useRef } from 'react';
import { PERMISSION, WORKFLOW_KIND } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useOutboundAction } from '@/hooks/use-warehouse-action';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { movementDocumentService } from '../services/movement-document.service';
import { movementCanAct } from '../utils/movement-document';
import type { MovementDocument, WorkflowKind } from '../types/warehouse-workflow.types';

export function useMovementDocumentActions(
  kind: WorkflowKind,
  warehouseId: number,
  document: MovementDocument | undefined,
  onSaved: () => void | Promise<void>
) {
  const { can } = useWmsSession();
  const confirmationPending = useRef(false);
  const confirm = useConfirmDialog();
  const action = useOutboundAction(warehouseId, onSaved);
  const executePermission =
    kind === WORKFLOW_KIND.PUTAWAY ? PERMISSION.PUTAWAY.CONFIRM : PERMISSION.TRANSFER.EXECUTE;
  const createPermission =
    kind === WORKFLOW_KIND.PUTAWAY ? PERMISSION.PUTAWAY.CONFIRM : PERMISSION.TRANSFER.CREATE;

  async function act(command: 'start' | 'cancel' | 'confirm') {
    const permission = command === 'cancel' ? createPermission : executePermission;
    if (
      !document ||
      document.warehouseId !== warehouseId ||
      action.busy ||
      confirmationPending.current ||
      !can(permission) ||
      !movementCanAct(document.status, command)
    )
      return;

    confirmationPending.current = true;
    try {
      if (
        command !== 'start' &&
        !(await confirm(
          command === 'confirm'
            ? `Xác nhận chuyển tồn phiếu ${document.taskNo}?`
            : `Hủy phiếu ${document.taskNo}?`,
          {
            id: `${kind}:${warehouseId}:${document.id}:${command}`,
            description:
              command === 'confirm'
                ? `Chuyển tồn từ vị trí nguồn sang vị trí đích cho ${document.items.length} dòng hàng của phiếu.`
                : 'Phiếu sẽ được giữ trong lịch sử.',
            confirmLabel: command === 'confirm' ? 'Xác nhận chuyển tồn' : 'Hủy phiếu',
            cancelLabel: 'Quay lại',
            destructive: command === 'cancel',
          }
        ))
      )
        return;
      await action.run(
        permission,
        command === 'confirm'
          ? `Đã xác nhận chuyển tồn phiếu ${document.taskNo}.`
          : 'Đã cập nhật phiếu.',
        () => movementDocumentService.action(kind, document.id, command, warehouseId)
      );
    } finally {
      confirmationPending.current = false;
    }
  }

  return { ...action, act };
}
