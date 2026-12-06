'use client';
import { useState } from 'react';
import type { OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { ORDER_STATUS, PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { deliveryDateForInput } from '../utils/outbound-draft.utils';
import { outboundScheduleSchema } from '../schemas/outbound.schema';
import { outboundScheduleBounds } from '../utils/outbound-schedule';
import { outboundService } from '../services/outbound.service';
export function useOutboundSchedule({
  order,
  actions,
}: {
  order: OutboundOrder;
  actions: ReturnType<typeof useOutboundAction>;
}) {
  const { can } = useWmsSession();
  const [delivery, setDelivery] = useState(deliveryDateForInput(order.deliveryDate));
  const [due, setDue] = useState(deliveryDateForInput(order.pickingDueAt));
  const editable =
    can(PERMISSION.OUTBOUND.CREATE) &&
    [ORDER_STATUS.DRAFT, ORDER_STATUS.ALLOCATED, ORDER_STATUS.SHORTAGE, ORDER_STATUS.RESERVED].some(
      (status) => status === order.status
    ) &&
    order.items.every((line) => Number(line.pickedQuantity) === 0);
  async function save() {
    try {
      const parsed = outboundScheduleSchema.safeParse({
        deliveryDate: delivery,
        pickingDueAt: due,
      });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message);
      if (!delivery) throw new Error('Nhập ngày giao dự kiến.');
      await actions.run(PERMISSION.OUTBOUND.CREATE, 'Đã cập nhật lịch và kiểm tra lại lô.', () =>
        outboundService.updateSchedule(order.id, {
          warehouseId: String(order.warehouseId),
          deliveryDate: new Date(delivery).toISOString(),
          pickingDueAt: due ? new Date(due).toISOString() : null,
        })
      );
    } catch (e) {
      actions.validationError(e);
    }
  }
  return {
    delivery,
    setDelivery,
    due,
    setDue,
    editable,
    save,
    bounds: outboundScheduleBounds(delivery, due),
  };
}
