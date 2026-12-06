'use client';

import { RECORD_STATUS, PERMISSION, ORDER_STATUS } from '@/constants';

import { useState } from 'react';
import { outboundDraftSchema } from '../schemas/outbound.schema';
import { outboundService } from '../services/outbound.service';
import { useWmsSession } from '@/features/auth/context/session-context';
import { isOutboundContextCurrent, useOutboundAction } from '@/hooks/use-warehouse-action';
import {
  createEmptyOutboundLine,
  type OutboundDraftLine,
  type OutboundDraftForm,
} from '../types/outbound-draft.types';
import type { OutboundOrder } from '../types/outbound.types';
import type { Sku } from '@/features/master-data/types/master-data.types';
import { deliveryDateForInput } from '../utils/outbound-draft.utils';
import { fixedSkuUnits, baseSkuUnit } from '@/features/master-data/utils/sku-units';
export function useOutboundCreate(
  warehouseId: number,
  skus: Sku[],
  onCreated: (order: OutboundOrder) => void,
  original?: OutboundOrder
) {
  const { user, workingWarehouse } = useWmsSession();
  const [form, setForm] = useState<OutboundDraftForm>({
    orderNo: original?.orderNo ?? '',
    customerName: original?.customerName ?? '',
    customerPhone: original?.customerPhone ?? '',
    shippingAddress: original?.shippingAddress ?? '',
    deliveryDate: deliveryDateForInput(original?.deliveryDate),
    pickingDueAt: deliveryDateForInput(original?.pickingDueAt),
    minimumShelfLifeDays: String(
      original?.minimumShelfLifeDays ?? original?.shelfLifePolicy?.minimumShelfLifeDays ?? 2
    ),
    note: original?.note ?? '',
  });
  const [lines, setLines] = useState<OutboundDraftLine[]>(() =>
    original
      ? original.items.map((l, index) => ({
          key: index + 1,
          skuId: String(l.skuId),
          quantity: String(l.requestedQuantity),
          unitPrice: String(l.unitPrice),
          minimumShelfLifeDays: String(
            l.minimumShelfLifeDays ??
              original.minimumShelfLifeDays ??
              original.shelfLifePolicy?.minimumShelfLifeDays ??
              2
          ),
          ...(l.uomId ? { uomId: l.uomId, uomLabel: l.uom?.code } : {}),
        }))
      : [createEmptyOutboundLine(1)]
  );
  const action = useOutboundAction(warehouseId, () => {});
  const set = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  async function submit() {
    try {
      if (
        original &&
        (original.status !== ORDER_STATUS.DRAFT ||
          original.items.some((l) => l.allocations.length > 0))
      )
        throw new Error('Chỉ sửa đơn nháp chưa có lịch sử phân bổ.');
      const parsed = outboundDraftSchema.parse({ ...form, items: lines });
      if (
        !parsed.deliveryDate &&
        parsed.items.some((i) => skus.find((s) => s.id === i.skuId)?.isExpiryTracked)
      )
        throw new Error('Nhập ngày giao dự kiến để chọn lô đủ hạn sử dụng.');
      if (
        parsed.items.some(
          (i) => !skus.some((s) => s.id === i.skuId && s.status === RECORD_STATUS.ACTIVE)
        )
      )
        throw new Error('Chọn SKU đang hoạt động.');
      for (const item of parsed.items) {
        const sku = skus.find((sku) => sku.id === item.skuId);
        const unit = item.uomId
          ? fixedSkuUnits(sku).find((unit) => unit.uomId === item.uomId)
          : baseSkuUnit(sku);
        if (!unit) throw new Error('Chọn đơn vị cố định đang hoạt động của SKU.');
        item.uomId = unit.uomId;
      }
      await action.run(
        PERMISSION.OUTBOUND.CREATE,
        original ? 'Đã cập nhật đơn.' : 'Đã tạo đơn.',
        async () => {
          const body = {
            ...parsed,
            warehouseId,
            customerPhone: original ? parsed.customerPhone : parsed.customerPhone || undefined,
            deliveryDate: parsed.deliveryDate
              ? new Date(parsed.deliveryDate).toISOString()
              : undefined,
            pickingDueAt: parsed.pickingDueAt
              ? new Date(parsed.pickingDueAt).toISOString()
              : undefined,
            note: original ? parsed.note : parsed.note || undefined,
          };
          const order = original
            ? await outboundService.editOrder(original.id, body)
            : await outboundService.createOrder(body);
          if (isOutboundContextCurrent(user.id, warehouseId, workingWarehouse.id)) onCreated(order);
        }
      );
    } catch (caught) {
      action.validationError(caught);
    }
  }
  return {
    form,
    lines,
    set,
    setLines,
    ...action,
    submit,
    addLine: () =>
      setLines((prev) => [
        ...prev,
        createEmptyOutboundLine(Math.max(...prev.map((line) => line.key)) + 1),
      ]),
    updateLine: (key: number, patch: Partial<OutboundDraftLine>) =>
      setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line))),
    removeLine: (key: number) => setLines((prev) => prev.filter((line) => line.key !== key)),
  };
}
