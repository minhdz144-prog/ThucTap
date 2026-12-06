'use client';
import { useCallback } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { useOutboundAction } from '@/hooks/use-warehouse-action';
import { stockAdjustmentService } from '../services/stock-adjustment.service';
import type { StockAdjustment, StockAdjustmentReviewAction } from '../types/stock-adjustment.types';
export function useStockAdjustmentList({ warehouseId }: { warehouseId?: number }) {
  const { user, can } = useWmsSession();
  const fetcher = useCallback(() => stockAdjustmentService.list(warehouseId!), [warehouseId]);
  const r = useScopedResource(
    `${user.id}:${warehouseId}:adjustments`,
    Boolean(warehouseId) && can(PERMISSION.STOCK.READ),
    fetcher
  );
  const actions = useOutboundAction(warehouseId ?? 0, r.reload),
    confirm = useConfirmDialog();
  async function review(item: StockAdjustment, action: StockAdjustmentReviewAction) {
    if (
      !(await confirm(
        `${action === 'approve' ? 'Duyệt' : 'Từ chối'} yêu cầu điều chỉnh #${item.id}?`,
        {
          description: `${item.inventory.sku?.name ?? `SKU #${item.inventory.skuId}`}: tồn hệ thống ${item.systemQuantity}, thực đếm ${item.countedQuantity}. ${item.reason}`,
          destructive: action === 'reject',
        }
      ))
    )
      return;
    await actions.run(
      PERMISSION.STOCK.APPROVE,
      'Đã xử lý yêu cầu điều chỉnh.',
      () => stockAdjustmentService.review(String(item.id), warehouseId!, action),
      true
    );
  }
  return { user, can, r, actions, review };
}
