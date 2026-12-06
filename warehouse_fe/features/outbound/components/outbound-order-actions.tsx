'use client';
import { useOutboundOrderActions } from '../hooks/use-outbound-order-actions';
import { Pencil, RotateCw, Trash2 } from 'lucide-react';
import { PERMISSION } from '@/constants';
import { Button } from '@/components/ui/button';
import type { OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { CreateDialog } from './outbound-workflow-dialog';

export function OutboundOrderActions({
  order,
  actions,
  onChanged,
  onReload,
  onContinue,
  continueDisabled,
}: {
  order: OutboundOrder;
  actions: ReturnType<typeof useOutboundAction>;
  onChanged: () => void | Promise<void>;
  onReload: () => void;
  onContinue: () => void;
  continueDisabled?: boolean;
}) {
  const { can, editing, setEditing, editable, cancellable, cancelOrder } = useOutboundOrderActions({
    order,
    actions,
  });

  return (
    <>
      <footer className="flex flex-col gap-3 border-t border-[#E1E6E3] bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex flex-wrap gap-2 [&>button]:flex-1 sm:[&>button]:flex-none">
          {can(PERMISSION.OUTBOUND.CREATE) && cancellable && (
            <Button
              variant="dangerOutline"
              disabled={actions.busy}
              onClick={() => void cancelOrder()}
            >
              <Trash2 aria-hidden="true" className="size-4" />
              Hủy đơn
            </Button>
          )}
          <Button variant="outline" disabled={actions.busy} onClick={onReload}>
            <RotateCw aria-hidden="true" className="size-4" />
            Tải lại đơn
          </Button>
          {can(PERMISSION.OUTBOUND.CREATE) && editable && (
            <Button variant="outline" disabled={actions.busy} onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" className="size-4" />
              Sửa đơn
            </Button>
          )}
        </div>
        <Button disabled={actions.busy || continueDisabled} onClick={onContinue}>
          Xác nhận / Tiếp tục
        </Button>
      </footer>
      {editing && (
        <CreateDialog
          original={order}
          warehouseId={order.warehouseId}
          onClose={() => setEditing(false)}
          onCreated={() => {
            setEditing(false);
            void onChanged();
          }}
        />
      )}
    </>
  );
}
