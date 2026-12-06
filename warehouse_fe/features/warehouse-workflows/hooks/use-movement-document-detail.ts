'use client';
import { useCallback, useState } from 'react';
import { PERMISSION, WORKFLOW_KIND } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useMovementDocumentActions } from '../hooks/use-movement-document-actions';
import { movementDocumentService } from '../services/movement-document.service';
import type { WorkflowKind } from '../types/warehouse-workflow.types';
export function useMovementDocumentDetail({
  kind,
  warehouseId,
  id,
  onSaved,
}: {
  kind: WorkflowKind;
  warehouseId: number;
  id: number;
  onSaved: () => void | Promise<void>;
}) {
  const { user, can } = useWmsSession();
  const showActions = kind !== WORKFLOW_KIND.PUTAWAY;
  const [editing, setEditing] = useState(false);
  const permission =
    kind === WORKFLOW_KIND.PUTAWAY ? PERMISSION.PUTAWAY.CONFIRM : PERMISSION.TRANSFER.EXECUTE;
  const createPermission =
    kind === WORKFLOW_KIND.PUTAWAY ? PERMISSION.PUTAWAY.CONFIRM : PERMISSION.TRANSFER.CREATE;
  const fetch = useCallback(
    () => movementDocumentService.detail(kind, id, warehouseId),
    [kind, id, warehouseId]
  );
  const r = useScopedResource(
    `${user.id}:${warehouseId}:${kind}:${id}`,
    can(createPermission),
    fetch
  );
  const saved = async () => {
    await r.reload();
    await onSaved();
  };
  const document = r.data;
  const a = useMovementDocumentActions(kind, warehouseId, document, saved);
  return {
    can,
    showActions,
    editing,
    setEditing,
    permission,
    createPermission,
    r,
    saved,
    document,
    a,
  };
}
