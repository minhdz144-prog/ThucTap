'use client';
import { returnCreateSteps } from '../schemas/return-form-steps';
import { useCallback, useState } from 'react';
import { PERMISSION, ACTION_OUTCOME, ROUTES } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useWarehouseCatalogs } from '@/hooks/use-warehouse-catalogs';
import { useDocumentAction } from '@/features/warehouse-workflows/hooks/use-document-action';
import { outboundService } from '@/features/outbound/services/outbound.service';
import { normalizeReturnDrafts } from '../utils/return-line-view';
import { returnService } from '../services/return.service';
import { receiveReturnSchema } from '../schemas/return.schema';
import { receivePayload } from '../utils/return.utils';
import type { ReturnLineDraft } from '../types/return.types';
export function useReturnCreate(
  warehouseId: number,
  open: boolean,
  onSaved: () => void | Promise<void>
) {
  const { user, can, canAccess } = useWmsSession();
  const action = useDocumentAction(
    warehouseId,
    'receive-return',
    receiveReturnSchema.parse,
    onSaved
  );
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [orderId, setOrderId] = useState<number | null>(null);
  const [rawValues, setValues] = useState<Record<string, ReturnLineDraft>>({});
  const [returnNo, setReturnNo] = useState(''),
    [reason, setReason] = useState(''),
    [note, setNote] = useState('');
  const catalogs = useWarehouseCatalogs(warehouseId, open);
  const fetchOrders = useCallback(
    () =>
      outboundService.list({
        warehouseId,
        page,
        pageSize,
        returnable: true,
        search: search.trim() || undefined,
      }),
    [warehouseId, page, pageSize, search]
  );
  const orders = useScopedResource(
    `${user.id}:${warehouseId}:${page}:${pageSize}:${search}`,
    open && can(PERMISSION.OUTBOUND.READ),
    fetchOrders
  );
  const fetchQuota = useCallback(
    () => returnService.quota(orderId!, warehouseId),
    [orderId, warehouseId]
  );
  const quota = useScopedResource(
    `${user.id}:${warehouseId}:${orderId}`,
    open && Boolean(orderId) && can(PERMISSION.OUTBOUND.RETURN),
    fetchQuota
  );
  const values = normalizeReturnDrafts(
    rawValues,
    catalogs.locations.error ? undefined : (catalogs.locations.data ?? undefined),
    warehouseId,
    Boolean(action.pending)
  );
  async function submit() {
    const outcome = await action.submit(
      PERMISSION.OUTBOUND.RETURN,
      'Đã tiếp nhận hàng trả.',
      () => {
        if (!quota.data) throw new Error('Chọn đơn đã giao và tải số lượng còn được trả.');
        const code = returnNo.trim() || `RET-${crypto.randomUUID()}`;
        setReturnNo(code);
        return receivePayload(
          quota.data,
          values,
          catalogs.locations.data ?? [],
          code,
          reason,
          note
        );
      },
      returnService.receive
    );
    if (outcome === ACTION_OUTCOME.SAVED) {
      setValues({});
      setReturnNo('');
      setReason('');
      setNote('');
      setOrderId(null);
    }
  }
  const canCreate =
    can(PERMISSION.OUTBOUND.RETURN) &&
    can(PERMISSION.OUTBOUND.READ) &&
    can(PERMISSION.LOCATION.READ);
  const steps = returnCreateSteps({
    quota,
    catalogs,
    values,
    returnNo,
    reason,
    note,
    orderId,
    canCreate,
    action,
  });
  return {
    locationsHref:
      canAccess(ROUTES.LOCATIONS) &&
      (can(PERMISSION.LOCATION.CREATE) || can(PERMISSION.LOCATION.UPDATE))
        ? ROUTES.LOCATIONS
        : undefined,
    changeLine: (id: string, value: ReturnLineDraft) =>
      setValues((old) => ({ ...old, [id]: value })),
    action,
    search,
    page,
    pageSize,
    orderId,
    values,
    returnNo,
    reason,
    note,
    catalogs,
    orders,
    quota,
    submit,
    setPage,
    setPageSize,
    setReason,
    setNote,
    setReturnNo,
    setValues,
    changeSearch: (value: string) => {
      setSearch(value.slice(0, 100));
      setPage(1);
      setOrderId(null);
      setValues({});
    },
    selectOrder: (value: string) => {
      setOrderId(value ? Number(value) : null);
      setValues({});
    },
    canCreate,
    steps,
  };
}
