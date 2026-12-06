'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { PERMISSION, RECORD_STATUS, STATUS_LABEL } from '@/constants';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBadge } from '@/components/common/status-badge';
import { WarehouseFields } from './warehouse-fields';
import { LocationTreeSection } from './location-tree-section';
import type { useWarehouseLocationPage } from '@/features/locations/hooks/use-warehouse-location-page';

export function WarehouseDetailsContent({
  state,
}: {
  state: ReturnType<typeof useWarehouseLocationPage>;
}) {
  const warehouse = state.selectedWarehouse;
  if (!warehouse) return null;
  return (
    <>
      {state.details?.mode === 'edit' ? (
        <WarehouseFields value={state.warehouseForm} onChange={state.setWarehouseForm} editing />
      ) : (
        <dl className="grid gap-2 rounded-lg bg-[#F7FAF8] p-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
          <div>
            <dt className="text-xs text-[#77827B]">Mã kho</dt>
            <dd className="mt-1 font-mono font-semibold">{warehouse.code}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#77827B]">Trạng thái</dt>
            <dd className="mt-1">
              <StatusBadge
                status={
                  warehouse.status === RECORD_STATUS.ACTIVE
                    ? STATUS_LABEL.ACTIVE
                    : STATUS_LABEL.INACTIVE
                }
              />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-[#77827B]">Địa chỉ</dt>
            <dd className="mt-1">{warehouse.address || 'Chưa có địa chỉ'}</dd>
          </div>
        </dl>
      )}
      {state.error && <WorkflowFeedback error={state.error} />}
      {state.can(PERMISSION.LOCATION.READ) && <LocationTreeSection state={state} />}
    </>
  );
}

export function WarehouseDetailsDialog({
  state,
}: {
  state: ReturnType<typeof useWarehouseLocationPage>;
}) {
  return (
    <Dialog
      open={Boolean(state.details) && !state.editor && !state.deletion}
      onOpenChange={(open) => {
        if (!open) state.closeDetails();
      }}
    >
      <FormDialogContent
        className="max-w-6xl"
        onEscapeKeyDown={(event) => {
          if (state.busy) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (state.busy) event.preventDefault();
        }}
        header={
          <DialogHeader>
            <DialogTitle>
              {state.details?.mode === 'edit' ? 'Sửa kho' : 'Chi tiết kho'} ·{' '}
              {state.selectedWarehouse?.name}
            </DialogTitle>
            <DialogDescription>
              Thông tin kho và cây vị trí Khu → Dãy → Kệ → Ô kệ.
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            <Button variant="outline" disabled={state.busy} onClick={state.closeDetails}>
              Đóng
            </Button>
            {state.details?.mode === 'edit' && (
              <PrimaryButton
                disabled={state.busy || !state.can(PERMISSION.WAREHOUSE.UPDATE)}
                onClick={() => void state.save()}
              >
                {state.busy ? 'Đang lưu…' : 'Lưu thông tin kho'}
              </PrimaryButton>
            )}
          </DialogFooter>
        }
      >
        <WarehouseDetailsContent state={state} />
      </FormDialogContent>
    </Dialog>
  );
}
