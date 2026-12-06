'use client';
import { useCallback, useState } from 'react';
import { PERMISSION, WORKFLOW_KIND, DEFAULT_PAGINATION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { movementDocumentService } from '../services/movement-document.service';
import type { WorkflowKind } from '../types/warehouse-workflow.types';
export function useWarehouseWorkflowList({
  kind,
  warehouseId,
}: {
  kind: WorkflowKind;
  warehouseId?: number;
}) {
  const { user, can } = useWmsSession();
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('');
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE),
    [pageSize, setPageSize] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const [creating, setCreating] = useState(false),
    [selected, setSelected] = useState<{ id: number; warehouseId: number } | null>(null);
  const permission =
    kind === WORKFLOW_KIND.PUTAWAY ? PERMISSION.PUTAWAY.CONFIRM : PERMISSION.TRANSFER.CREATE;
  const readable = can(permission);
  const fetch = useCallback(
    () =>
      movementDocumentService.list(kind, {
        warehouseId,
        page,
        pageSize,
        search: search.trim() || undefined,
        status: status || undefined,
      }),
    [kind, warehouseId, page, pageSize, search, status]
  );
  const r = useScopedResource(
    [user.id, warehouseId, kind, search, status, page, pageSize].join(':'),
    readable,
    fetch
  );
  return {
    can,
    search,
    setSearch,
    status,
    setStatus,
    page,
    setPage,
    pageSize,
    setPageSize,
    creating,
    setCreating,
    selected,
    setSelected,
    permission,
    readable,
    r,
  };
}
