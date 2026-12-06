'use client';
import { useEffect, useRef, useState } from 'react';
import { PERMISSION, WORKFLOW_KIND, LOCATION_PURPOSE, ACTION_OUTCOME } from '@/constants';
import { useWarehouseCatalogs } from '@/hooks/use-warehouse-catalogs';
import { useOutboundAction, isOutboundContextCurrent } from '@/hooks/use-warehouse-action';
import { useWmsSession } from '@/features/auth/context/session-context';
import { quantitySchema } from '@/features/outbound/schemas/outbound.schema';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import { baseSkuUnit, fixedSkuUnits } from '@/features/master-data/utils/sku-units';
import { warehouseWorkflowService } from '../services/warehouse-workflow.service';
import { movementDocumentService } from '../services/movement-document.service';
import { movementDocumentSchema, movementDraft, movementCanAct } from '../utils/movement-document';
import type {
  MovementDocument,
  MovementLineDraft,
  WorkflowKind,
} from '../types/warehouse-workflow.types';
export const emptyMovementLine = (key: number): MovementLineDraft => ({
  key,
  skuId: '',
  fromLocationId: '',
  toLocationId: '',
  quantity: '',
  lotId: '',
  lotNo: '',
  uomId: '',
});
export function useMovementEditor(
  kind: WorkflowKind,
  warehouseId: number,
  document: MovementDocument | undefined,
  onSaved: () => void | Promise<void>,
  initialLines?: MovementLineDraft[],
  onCreated?: (document: MovementDocument) => void | Promise<void>,
  receiptId?: number
) {
  const { user, can, warehouses } = useWmsSession();
  const suggestionRequest = useRef(0);
  useEffect(
    () => () => {
      suggestionRequest.current++;
    },
    [user.id, warehouseId]
  );
  const [lines, setLines] = useState<MovementLineDraft[]>(() =>
    document
      ? movementDraft(document)
      : initialLines?.length
        ? initialLines
        : [emptyMovementLine(1)]
  );
  const [taskNo, setTaskNo] = useState(
    () =>
      document?.taskNo ?? `${kind === WORKFLOW_KIND.PUTAWAY ? 'PA' : 'TR'}-${crypto.randomUUID()}`
  );
  const [destinationWarehouseId, setDestinationWarehouseId] = useState(
    String(document?.destinationWarehouseId ?? warehouseId)
  );
  const destinationCatalogs = useWarehouseCatalogs(Number(destinationWarehouseId));
  const [note, setNote] = useState(document?.note ?? '');
  const [suggestion, setSuggestion] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const nextKey = useRef(lines.length + 1);
  const catalogs = useWarehouseCatalogs(warehouseId);
  const savedDocument = useRef<MovementDocument | undefined>(undefined);
  const action = useOutboundAction(warehouseId, async () => {
    if (savedDocument.current && onCreated) await onCreated(savedDocument.current);
    await onSaved();
  });
  const permission =
    kind === WORKFLOW_KIND.PUTAWAY ? PERMISSION.PUTAWAY.CONFIRM : PERMISSION.TRANSFER.CREATE;
  const locations = catalogs.bins;
  const from = locations.filter(
    (l) => kind !== WORKFLOW_KIND.PUTAWAY || l.purpose === LOCATION_PURPOSE.RECV
  );
  const to = (kind === WORKFLOW_KIND.TRANSFER ? destinationCatalogs.bins : locations).filter(
    (l) =>
      l.canPutaway !== false &&
      l.canStore !== false &&
      (kind !== WORKFLOW_KIND.PUTAWAY ||
        [LOCATION_PURPOSE.STORAGE, LOCATION_PURPOSE.NEAR_EXPIRY].some(
          (purpose) => l.purpose === purpose
        ))
  );
  function update(key: number, patch: Partial<(typeof lines)[number]>) {
    suggestionRequest.current++;
    setSuggestion('');
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }
  async function submit() {
    if (uncertain || (document && !movementCanAct(document.status, 'edit'))) return;
    try {
      const body = movementDocumentSchema.parse({
        warehouseId,
        ...(kind === WORKFLOW_KIND.TRANSFER && Number(destinationWarehouseId) !== warehouseId
          ? { destinationWarehouseId: Number(destinationWarehouseId) }
          : {}),
        taskNo,
        note,
        ...((document?.receiptId ?? receiptId)
          ? { receiptId: document?.receiptId ?? receiptId }
          : {}),
        items: lines.map((l) => ({
          ...l,
          uomId: l.uomId || undefined,
          lotId: l.lotId || undefined,
          lotNo: l.lotNo || undefined,
        })),
      });
      for (const i of body.items) {
        const sku = catalogs.activeSkus.find((s) => s.id === i.skuId);
        if (!sku || (sku.isLotTracked && (!i.lotId || !i.lotNo)))
          throw new Error('Chọn SKU đang hoạt động và chọn lô có tồn tại vị trí nguồn.');
        const unit = i.uomId
          ? fixedSkuUnits(sku).find((unit) => unit.uomId === i.uomId)
          : baseSkuUnit(sku);
        if (!unit) throw new Error('Chọn đơn vị cố định đang hoạt động của SKU.');
        i.uomId = unit.uomId;
        if (
          !from.some((l) => l.id === i.fromLocationId) ||
          !to.some((l) => l.id === i.toLocationId)
        )
          throw new Error('Chọn vị trí hợp lệ thuộc kho đang làm việc.');
      }
      const result = await action.run(permission, 'Đã lưu phiếu.', async () => {
        savedDocument.current = undefined;
        const saved = document
          ? await movementDocumentService.edit(kind, document.id, body)
          : await movementDocumentService.create(kind, body);
        if (!document) savedDocument.current = saved;
      });
      if (result === ACTION_OUTCOME.UNKNOWN) setUncertain(true);
    } catch (e) {
      action.validationError(e);
    }
  }
  async function suggest(key: number) {
    if (
      kind !== WORKFLOW_KIND.PUTAWAY ||
      !can(PERMISSION.PUTAWAY.CONFIRM) ||
      action.busy ||
      !isOutboundContextCurrent(user.id, warehouseId)
    )
      return;
    const request = ++suggestionRequest.current;
    const line = lines.find((l) => l.key === key);
    if (!line) return;
    try {
      const skuId = Number(line.skuId);
      let quantity = quantitySchema.parse(line.quantity);
      if (!Number.isSafeInteger(skuId) || skuId <= 0 || !Number.isFinite(quantity) || quantity <= 0)
        throw new Error('Chọn SKU và số lượng hợp lệ.');
      const sku = catalogs.activeSkus.find((sku) => sku.id === skuId);
      const unit = line.uomId
        ? fixedSkuUnits(sku).find((unit) => String(unit.uomId) === line.uomId)
        : baseSkuUnit(sku);
      if (!unit) throw new Error('Chọn đơn vị quy đổi hợp lệ.');
      quantity = (await masterDataService.convert({ skuId, fromUomId: unit.uomId, quantity }))
        .convertedQuantity;
      // Suggestions are read-only and must not trigger the editor's saved callback.
      const data = await warehouseWorkflowService.suggestPutaway({ warehouseId, skuId, quantity });
      if (request !== suggestionRequest.current || !isOutboundContextCurrent(user.id, warehouseId))
        return;
      const target = data.recommendedLocations.find(
        (l) =>
          (l.availableCapacity === null || l.availableCapacity >= quantity) &&
          String(l.locationId) !== line.fromLocationId &&
          to.some((t) => t.id === l.locationId)
      );
      if (target) {
        update(key, { toLocationId: String(target.locationId) });
        setSuggestion(`Gợi ý: ${target.fullPath || target.code}`);
      } else setSuggestion('Không có vị trí đủ sức chứa.');
    } catch (e) {
      action.validationError(e);
    }
  }
  return {
    lines,
    taskNo,
    setTaskNo,
    note,
    setNote,
    destinationWarehouseId,
    warehouses,
    setDestinationWarehouseId: (value: string) => {
      setDestinationWarehouseId(value);
      setLines((prev) => prev.map((line) => ({ ...line, toLocationId: '' })));
    },
    suggestion,
    uncertain,
    catalogs,
    destinationCatalogs,
    from,
    to,
    action,
    permission,
    update,
    submit,
    suggest,
    add: () => setLines((prev) => [...prev, emptyMovementLine(nextKey.current++)]),
    remove: (key: number) => setLines((prev) => prev.filter((l) => l.key !== key)),
  };
}
