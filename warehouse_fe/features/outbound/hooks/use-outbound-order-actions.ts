'use client';
import { useState } from 'react';
import { ORDER_STATUS, PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import type { OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { outboundService } from '../services/outbound.service';
export function useOutboundOrderActions({
  order,
  actions,
}: {
  order: OutboundOrder;
  actions: ReturnType<typeof useOutboundAction>;
}) {
  const { can } = useWmsSession();
  const confirm = useConfirmDialog();
  const [editing, setEditing] = useState(false);
  const editable =
    order.status === ORDER_STATUS.DRAFT &&
    order.items.every((line) => line.allocations.length === 0);
  const cancellable =
    order.status !== ORDER_STATUS.SHIPPED &&
    order.status !== ORDER_STATUS.PARTIALLY_SHIPPED &&
    order.status !== ORDER_STATUS.CANCELLED;

  async function cancelOrder() {
    const accepted = await confirm(`Hủy đơn ${order.orderNo}?`, {
      description:
        'Hàng đã soạn sẽ được hoàn về vị trí nguồn và toàn bộ khoản giữ hàng sẽ được giải phóng.',
      confirmLabel: 'Hủy đơn',
      cancelLabel: 'Quay lại',
      destructive: true,
    });
    if (!accepted) return;
    await actions.run(PERMISSION.OUTBOUND.CREATE, 'Đã hủy đơn.', () =>
      outboundService.cancelOrder(order.id, order.warehouseId)
    );
  }
  return { can, editing, setEditing, editable, cancellable, cancelOrder };
}
