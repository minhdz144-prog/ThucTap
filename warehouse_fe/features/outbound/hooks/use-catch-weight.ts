'use client';
import { catchWeightView } from '../utils/catch-weight';
import { useState } from 'react';
import { PERMISSION, ORDER_STATUS, UOM_TYPE } from '@/constants';
import { quantitySchema } from '../schemas/outbound.schema';
import { outboundService } from '../services/outbound.service';
import type { OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import type { Uom } from '@/features/master-data/types/master-data.types';
export function useCatchWeight(
  order: OutboundOrder,
  actions: ReturnType<typeof useOutboundAction>,
  uoms: Uom[]
) {
  const defaults = catchWeightView(order, () => true);
  const [selectedLineId, setLineId] = useState(''),
    [weight, setWeight] = useState(''),
    [selectedUomId, setUomId] = useState(''),
    [note, setNote] = useState('');
  const lineId = selectedLineId || String(defaults.pending[0]?.id ?? defaults.lines[0]?.id ?? '');
  const uomId = selectedUomId || (uoms.length === 1 ? String(uoms[0].id) : '');
  async function submit() {
    try {
      if (![ORDER_STATUS.STAGED, ORDER_STATUS.PACKING].some((s) => s === order.status))
        throw new Error('Cần soạn đủ hàng và cân trước khi đóng gói.');
      const line = order.items.find((l) => String(l.id) === lineId && l.sku.isCatchWeight);
      if (
        !line ||
        !uoms.some((u) => String(u.id) === uomId && u.isActive && u.uomType === UOM_TYPE.WEIGHT)
      )
        throw new Error('Chọn dòng cân thực tế và đơn vị khối lượng hợp lệ.');
      const theoreticalQuantity = quantitySchema.parse(String(line.targetQuantity)),
        actualWeight = quantitySchema.parse(weight);
      if (note.length > 2000) throw new Error('Ghi chú tối đa 2000 ký tự.');
      await actions.run(PERMISSION.OUTBOUND.PICK, 'Đã ghi nhận cân thực tế.', () =>
        outboundService.catchWeight({
          warehouseId: order.warehouseId,
          orderNo: order.orderNo,
          lineId: line.id,
          skuId: line.skuId,
          theoreticalQuantity,
          actualWeight,
          uomId: Number(uomId),
          note: note.trim() || undefined,
        })
      );
    } catch (e) {
      actions.validationError(e);
    }
  }
  return {
    lineId,
    setLineId,
    theoretical: String(order.items.find((l) => String(l.id) === lineId)?.targetQuantity ?? ''),
    weight,
    setWeight,
    uomId,
    setUomId,
    note,
    setNote,
    submit,
  };
}
