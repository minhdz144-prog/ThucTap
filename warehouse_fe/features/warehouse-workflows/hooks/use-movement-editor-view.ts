'use client';
import { useMovementSourceStock } from './use-movement-source-stock';
import { baseSkuUnit } from '@/features/master-data/utils/sku-units';
import { movementEditorSteps } from '../schemas/movement-form-steps';
import { useCallback } from 'react';
import { WORKFLOW_KIND, PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useMovementEditor } from '../hooks/use-movement-editor';
import { movementDocumentService } from '../services/movement-document.service';
import type {
  MovementDocument,
  MovementLineDraft,
  WorkflowKind,
} from '../types/warehouse-workflow.types';
export function useMovementEditorView({
  kind,
  warehouseId,
  document,
  initialLines,
  receiptId,
  onCreated,
  onSaved,
}: {
  kind: WorkflowKind;
  warehouseId: number;
  document?: MovementDocument;
  initialLines?: MovementLineDraft[];
  receiptId?: number;
  onCreated?: (document: MovementDocument) => void | Promise<void>;
  onSaved: () => void | Promise<void>;
}) {
  const { can, user } = useWmsSession();
  const f = useMovementEditor(
    kind,
    warehouseId,
    document,
    onSaved,
    initialLines,
    onCreated,
    receiptId
  );
  const fetch = useCallback(
    () => movementDocumentService.pending(warehouseId, receiptId),
    [warehouseId, receiptId]
  );
  const pending = useScopedResource(
    `${user.id}:${warehouseId}:${receiptId ?? 'all'}:pending-stock`,
    kind === WORKFLOW_KIND.PUTAWAY && can(PERMISSION.PUTAWAY.CONFIRM),
    fetch
  );
  const disabled = f.action.busy || f.uncertain;
  const sourceHints = useMovementSourceStock(warehouseId, f.lines, f.catalogs.activeSkus);
  const pendingOptions = (pending.data ?? []).map((item) => ({
    value: String(item.id),
    label: `${item.sku.skuCode} · ${item.lot?.lotNo ?? 'Không lô'} · ${item.location.code} · khả dụng ${item.qtyAvailable} đơn vị cơ sở`,
  }));
  const selectPending = (id: string) => {
    const item = pending.data?.find((item) => String(item.id) === id);
    if (!item || !f.lines.length) return;
    const sku = f.catalogs.activeSkus.find((sku) => sku.id === item.skuId);
    f.update(f.lines[0].key, {
      skuId: String(item.skuId),
      fromLocationId: String(item.locationId),
      quantity: receiptId ? '' : String(item.qtyAvailable),
      lotId: item.lotId ? String(item.lotId) : '',
      lotNo: item.lot?.lotNo ?? '',
      uomId: String(baseSkuUnit(sku)?.uomId ?? ''),
      toLocationId: '',
    });
  };
  return {
    can,
    f,
    pending,
    pendingOptions,
    selectPending,
    sourceHints,
    disabled,
    steps: movementEditorSteps(warehouseId, f),
  };
}
