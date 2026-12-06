import {
  RETURN_DISPOSITION,
  RETURN_STATUS,
  RETURN_EVENT,
  RETURN_MOVEMENT,
  LOCATION_TYPE,
} from '@/constants';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import {
  quantityNumber,
  quantityString,
  scaledQuantity,
} from '@/features/warehouse-workflows/utils/quantity';
import { RETURN_PURPOSES } from '../return.constants';
import type {
  ReturnQuota,
  ReturnQuotaLine,
  ReturnReceipt,
  ReturnLineDraft,
  ReturnAction,
  ReturnActionPayload,
} from '../types/return.types';
import {
  receiveReturnSchema,
  returnQcSchema,
  returnDestroySchema,
  returnReverseSchema,
} from '../schemas/return.schema';
export const returnLineKey = (line: ReturnQuotaLine) =>
  `${line.orderLineId}:${line.lotId ?? 'none'}`;
export function returnLocations(
  locations: WarehouseLocation[],
  warehouseId: number,
  disposition: ReturnLineDraft['disposition']
) {
  return locations.filter(
    (l) =>
      l.warehouseId === warehouseId &&
      l.locationType === LOCATION_TYPE.BIN &&
      l.isActive &&
      l.purpose === RETURN_PURPOSES[disposition]
  );
}
export function receivePayload(
  quota: ReturnQuota,
  values: Record<string, ReturnLineDraft>,
  locations: WarehouseLocation[],
  returnNo: string,
  reason: string,
  note: string
) {
  if (quota.legacyUnlinkedCount > 0)
    throw new Error('Kho có phiếu trả cũ cần đối soát trước khi nhận thêm.');
  const items = quota.items.flatMap((line) => {
    const draft = values[returnLineKey(line)];
    if (!draft?.quantity.trim()) return [];
    const returnedQuantity = quantityNumber(draft.quantity);
    if (scaledQuantity(draft.quantity) > scaledQuantity(line.remainingQuantity))
      throw new Error(
        `${line.skuCode} / ${line.lotNo ?? 'không lô'}: trả vượt lượng còn được trả.`
      );
    const location = returnLocations(locations, quota.warehouseId, draft.disposition).find(
      (l) => String(l.id) === draft.locationId
    );
    if (!location) throw new Error('Chọn ô kệ nhận phù hợp với phân loại và kho của đơn.');
    return [
      {
        orderLineId: line.orderLineId,
        skuId: line.skuId,
        ...(line.lotId ? { lotId: line.lotId } : {}),
        returnedQuantity,
        disposition: draft.disposition,
        targetLocationId: location.id,
      },
    ];
  });
  return receiveReturnSchema.parse({
    warehouseId: quota.warehouseId,
    returnNo,
    originalOrderNo: quota.originalOrderNo,
    returnReason: reason,
    note: note || undefined,
    items,
  });
}
export function pendingQcQuantity(receipt: ReturnReceipt, receiptEntryId: string) {
  const item = receipt.items.find((i) => i.receiptEntryId === receiptEntryId);
  if (
    !item ||
    item.disposition !== RETURN_DISPOSITION.QC_PENDING ||
    receipt.status === RETURN_STATUS.REVERSED
  )
    return '0';
  const out = receipt.inspectionEvents
    .filter(
      (e) =>
        e.movementType === RETURN_MOVEMENT.QC_OUT && e.metadata?.receiptEntryId === receiptEntryId
    )
    .reduce((sum, e) => sum + scaledQuantity(e.quantity, true), BigInt(0));
  return quantityString(scaledQuantity(item.quantityExact) + out);
}
export function damagedSources(receipt: ReturnReceipt) {
  if (receipt.legacyUnlinked || receipt.status === RETURN_STATUS.REVERSED) return [];
  const sources = [
    ...receipt.items
      .filter((i) => i.disposition === RETURN_DISPOSITION.DAMAGED)
      .map((i) => ({
        id: i.receiptEntryId,
        skuCode: i.skuCode,
        lotNo: i.lotNo,
        locationId: String(i.targetLocationId),
        quantity: i.quantityExact,
      })),
    ...receipt.inspectionEvents
      .filter(
        (e) =>
          e.movementType === RETURN_MOVEMENT.QC_IN &&
          e.metadata?.disposition === RETURN_DISPOSITION.DAMAGED
      )
      .map((e) => {
        const item = receipt.items.find((i) => i.receiptEntryId === e.metadata?.receiptEntryId);
        return {
          id: e.ledgerId,
          skuCode: item?.skuCode ?? 'Hàng trả',
          lotNo: item?.lotNo ?? null,
          locationId: e.locationId,
          quantity: e.quantity,
        };
      }),
  ];
  return sources
    .map((s) => {
      const out = receipt.inspectionEvents
        .filter(
          (e) => e.movementType === RETURN_MOVEMENT.DESTROY && e.metadata?.stockEntryId === s.id
        )
        .reduce((sum, e) => sum + scaledQuantity(e.quantity, true), BigInt(0));
      return { ...s, remaining: quantityString(scaledQuantity(s.quantity) + out) };
    })
    .filter((s) => scaledQuantity(s.remaining) > BigInt(0));
}
export function canReverseReturn(receipt: ReturnReceipt) {
  return (
    !receipt.legacyUnlinked &&
    receipt.status !== RETURN_STATUS.REVERSED &&
    !receipt.inspectionEvents.some(
      (e) => e.metadata?.event === RETURN_EVENT.QC || e.metadata?.event === RETURN_EVENT.DESTROY
    )
  );
}
export function returnActionPayload(
  receipt: ReturnReceipt,
  action: ReturnAction,
  values: Record<string, ReturnLineDraft>,
  locations: WarehouseLocation[],
  operationNo: string,
  reason: string,
  note: string
): ReturnActionPayload {
  if (receipt.legacyUnlinked || receipt.status === RETURN_STATUS.REVERSED)
    throw new Error('Phiếu chưa liên kết hoặc đã đảo không thể xử lý.');
  const shared = { warehouseId: receipt.warehouseId, operationNo };
  if (action === 'reverse') {
    if (!canReverseReturn(receipt)) throw new Error('Chỉ đảo phiếu chưa QC hoặc hủy vật lý.');
    return returnReverseSchema.parse({ ...shared, reason });
  }
  if (action === 'destroy')
    return returnDestroySchema.parse({
      ...shared,
      reason,
      items: damagedSources(receipt).flatMap((source) => {
        const value = values[source.id]?.quantity;
        if (!value?.trim()) return [];
        if (scaledQuantity(value) > scaledQuantity(source.remaining))
          throw new Error('Số lượng hủy vượt lượng hàng lỗi còn lại.');
        return [{ stockEntryId: source.id, quantity: quantityNumber(value) }];
      }),
    });
  return returnQcSchema.parse({
    ...shared,
    note: note || undefined,
    items: receipt.items.flatMap((item) => {
      const draft = values[item.receiptEntryId];
      if (!draft?.quantity.trim()) return [];
      if (
        scaledQuantity(draft.quantity) >
        scaledQuantity(pendingQcQuantity(receipt, item.receiptEntryId))
      )
        throw new Error('Số lượng QC vượt lượng còn chờ kiểm tra.');
      if (draft.disposition === RETURN_DISPOSITION.QC_PENDING)
        throw new Error('Chọn kết quả QC bán lại hoặc hàng lỗi.');
      const location = returnLocations(locations, receipt.warehouseId, draft.disposition).find(
        (l) => String(l.id) === draft.locationId
      );
      if (!location) throw new Error('Chọn ô kệ phù hợp kết quả QC.');
      return [
        {
          receiptEntryId: item.receiptEntryId,
          quantity: quantityNumber(draft.quantity),
          disposition: draft.disposition,
          targetLocationId: location.id,
        },
      ];
    }),
  });
}
export function parseReturnAction(action: ReturnAction, value: unknown): ReturnActionPayload {
  return action === 'qc'
    ? returnQcSchema.parse(value)
    : action === 'destroy'
      ? returnDestroySchema.parse(value)
      : returnReverseSchema.parse(value);
}
