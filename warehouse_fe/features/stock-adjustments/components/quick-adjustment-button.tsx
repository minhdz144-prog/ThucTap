'use client';
import { useQuickAdjustment } from '../hooks/use-quick-adjustment';
import { SlidersHorizontal } from 'lucide-react';
import { PERMISSION } from '@/constants';
import { IconButton } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { StockAdjustmentRequest } from './stock-adjustment-request';

export function QuickAdjustmentButton({
  id,
  onSaved,
}: {
  id: string;
  onSaved?: () => void | Promise<void>;
}) {
  const { can, workingWarehouse, open, setOpen, busy, setBusy, resource } = useQuickAdjustment({
    id,
  });

  if (!can(PERMISSION.INVENTORY.READ) || !can(PERMISSION.STOCK.ADJUST)) return null;
  return (
    <>
      <IconButton
        aria-label={`Điều chỉnh tồn #${id}`}
        title="Điều chỉnh nhanh"
        onClick={() => setOpen(true)}
      >
        <SlidersHorizontal className="size-4" aria-hidden />
      </IconButton>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
      >
        <DialogContent
          className="max-w-xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>Điều chỉnh nhanh tồn kho</DialogTitle>
            <DialogDescription>
              {resource.data?.sku?.name ?? `Dòng tồn #${id}`} · Lô{' '}
              {resource.data?.lot?.lotNo ?? 'không lô'} ·{' '}
              {resource.data?.location?.fullPath ??
                resource.data?.location?.code ??
                'Đang tải vị trí'}
            </DialogDescription>
          </DialogHeader>
          <WorkflowFeedback
            error={resource.error}
            loading={resource.loading}
            onRetry={() => void resource.reload()}
          />
          {resource.data && (
            <StockAdjustmentRequest
              key={`${id}:${workingWarehouse.key}`}
              inventory={resource.data}
              onBusyChange={setBusy}
              onSaved={async () => {
                await resource.reload();
                await onSaved?.();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
