'use client';
import { useEffect, useState } from 'react';
import { adjustmentPayload } from '../utils/adjustment-payload';
import { subtractDecimalText } from '@/lib/numeric-contract';
import { PERMISSION, ACTION_OUTCOME } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useOutboundAction } from '@/hooks/use-warehouse-action';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import type { InventoryDetail } from '@/features/inventory/types/inventory.types';
import { stockAdjustmentService } from '../services/stock-adjustment.service';
export function useStockAdjustmentRequest({
  inventory,
  onSaved,
  onBusyChange,
}: {
  inventory: InventoryDetail;
  onSaved: () => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { can } = useWmsSession();
  const actions = useOutboundAction(inventory.warehouseId, onSaved);
  const unit = inventory.sku?.skuUoms?.[0]?.uom.code ?? 'đơn vị cơ sở';
  const confirm = useConfirmDialog();
  useEffect(() => {
    onBusyChange?.(actions.busy);
    return () => onBusyChange?.(false);
  }, [actions.busy, onBusyChange]);
  const [counted, setCounted] = useState(''),
    [reason, setReason] = useState(''),
    [uncertain, setUncertain] = useState(false);
  if (!can(PERMISSION.STOCK.ADJUST))
    return {
      can,
      actions,
      unit,
      counted,
      setCounted,
      reason,
      setReason,
      uncertain,
      submit,
      difference: undefined,
    };
  async function submit() {
    let payload: ReturnType<typeof adjustmentPayload>;
    try {
      payload = adjustmentPayload(inventory, counted, reason);
    } catch (error) {
      return actions.validationError(error);
    }
    if (
      !(await confirm('Gửi yêu cầu điều chỉnh tồn?', {
        description:
          'Dòng tồn sẽ tạm ngừng phân bổ. Một người khác có quyền duyệt phải xác nhận trước khi tồn vật lý thay đổi.',
      }))
    )
      return;
    const result = await actions.run(
      PERMISSION.STOCK.ADJUST,
      'Đã gửi yêu cầu điều chỉnh chờ duyệt.',
      () => stockAdjustmentService.request(payload),
      true
    );
    setUncertain(result === ACTION_OUTCOME.UNKNOWN);
  }
  let difference: string | undefined;
  try {
    difference = subtractDecimalText(counted, inventory.qtyOnHand);
  } catch {
    /* Incomplete input. */
  }
  return {
    can,
    actions,
    unit,
    counted,
    setCounted,
    reason,
    setReason,
    uncertain,
    submit,
    difference,
  };
}
