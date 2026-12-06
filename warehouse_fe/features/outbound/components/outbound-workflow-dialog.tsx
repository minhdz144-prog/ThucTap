'use client';
import { useOutboundCreateForm } from '../hooks/use-outbound-create-form';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { PERMISSION, WAREHOUSE_SCOPE } from '@/constants';
import { useState, type ReactNode } from 'react';
import { FormStep } from '@/components/ui/form-steps';
import { fixedSkuUnits, baseSkuUnit } from '@/features/master-data/utils/sku-units';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { Button } from '@/components/ui/button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Plus } from 'lucide-react';
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogHeader,
  DialogFooter,
} from '@/components/ui/dialog';
import { TextField, SelectField } from '@/components/ui/fields';
import { useWmsSession } from '@/features/auth/context/session-context';
import { OutboundOrderForm } from './outbound-order-form';
import type { OutboundOrder } from '../types/outbound.types';
export function OutboundWorkflowDialog({
  onCreated,
}: {
  onCreated: (order: OutboundOrder) => void;
}) {
  const { can, workingWarehouse } = useWmsSession();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PrimaryButton
        type="button"
        className="w-full sm:w-auto"
        disabled={
          workingWarehouse.key === WAREHOUSE_SCOPE.UNASSIGNED || !can(PERMISSION.OUTBOUND.CREATE)
        }
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" className="size-4" /> Tạo đơn xuất
      </PrimaryButton>
      {open && (
        <CreateDialog
          key={workingWarehouse.key}
          warehouseId={workingWarehouse.id ? Number(workingWarehouse.id) : undefined}
          onClose={() => setOpen(false)}
          onCreated={(order) => {
            setOpen(false);
            onCreated(order);
          }}
        />
      )}
    </>
  );
}
export function CreateDialog({
  warehouseId,
  onClose,
  onCreated,
  original,
}: {
  warehouseId?: number;
  onClose: () => void;
  onCreated: (o: OutboundOrder) => void;
  original?: OutboundOrder;
}) {
  const { warehouses } = useWmsSession();
  const [chosenId, setChosenId] = useState('');
  const [busy, setBusy] = useState(false);
  const chosenWarehouse = warehouses.find((warehouse) => warehouse.id === chosenId);
  const effectiveId = warehouseId ?? (chosenWarehouse?.id ? Number(chosenWarehouse.id) : undefined);
  const warehouseName =
    warehouses.find((warehouse) => warehouse.id === String(effectiveId))?.name ??
    original?.warehouse?.name ??
    '';
  const header = (
    <DialogHeader>
      <DialogTitle>{original ? 'Sửa đơn xuất kho' : 'Tạo đơn xuất kho'}</DialogTitle>
      <DialogDescription>
        Chọn kho, khách hàng và mặt hàng; kiểm tra lịch giao trước khi lưu.
      </DialogDescription>
    </DialogHeader>
  );
  const warehouseField = (
    <>
      {warehouseId ? (
        <TextField label="Kho xuất hàng" disabled value={warehouseName} onValueChange={() => {}} />
      ) : (
        <SelectField
          label="Kho xuất hàng"
          required
          placeholder="Chọn kho"
          value={chosenId}
          disabled={busy}
          options={warehouses
            .filter((warehouse) => warehouse.id)
            .map((warehouse) => ({ value: warehouse.id!, label: warehouse.name }))}
          onValueChange={setChosenId}
        />
      )}
    </>
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      {effectiveId ? (
        <CreateOrderFields
          key={effectiveId}
          warehouseId={effectiveId}
          original={original}
          onCreated={onCreated}
          onClose={onClose}
          onBusyChange={setBusy}
          header={header}
          warehouseField={warehouseField}
        />
      ) : (
        <FormDialogContent
          className="max-w-3xl"
          header={header}
          footer={
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Hủy
              </Button>
              <PrimaryButton disabled>Tạo đơn xuất</PrimaryButton>
            </DialogFooter>
          }
        >
          {warehouseField}
          <p className="text-sm text-[#77827B]">
            Chọn kho xuất hàng để tiếp tục nhập thông tin đơn.
          </p>
        </FormDialogContent>
      )}
    </Dialog>
  );
}

function CreateOrderFields({
  warehouseId,
  onClose,
  onCreated,
  original,
  onBusyChange,
  header,
  warehouseField,
}: {
  warehouseId: number;
  onClose: () => void;
  onCreated: (order: OutboundOrder) => void;
  original?: OutboundOrder;
  onBusyChange: (busy: boolean) => void;
  header: ReactNode;
  warehouseField: ReactNode;
}) {
  const { can, options, f, ready, steps, submit, availability } = useOutboundCreateForm({
    warehouseId,
    onCreated,
    original,
    onBusyChange,
  });

  const orderFields = (section: 'customer' | 'products' | 'schedule') => (
    <OutboundOrderForm
      section={section}
      {...f.form}
      lines={f.lines}
      skus={options.activeSkus}
      availabilityHints={availability.hints}
      onCustomerNameChange={(v) => f.set('customerName', v)}
      onCustomerPhoneChange={(v) => f.set('customerPhone', v)}
      onShippingAddressChange={(v) => f.set('shippingAddress', v)}
      pickingDueAt={f.form.pickingDueAt}
      onPickingDueAtChange={(v) => f.set('pickingDueAt', v)}
      onDeliveryDateChange={(v) => f.set('deliveryDate', v)}
      onMinimumShelfLifeDaysChange={(v) => f.set('minimumShelfLifeDays', v)}
      onAddLine={f.addLine}
      onUpdateLine={f.updateLine}
      onRemoveLine={f.removeLine}
    />
  );
  return (
    <FormDialogContent
      className="max-w-3xl"
      busy={f.busy}
      onCancel={onClose}
      steps={steps}
      header={header}
      footer={
        <DialogFooter>
          <Button type="button" variant="outline" disabled={f.busy} onClick={onClose}>
            Hủy
          </Button>
          <PrimaryButton type="submit" disabled={f.busy || !ready}>
            {f.busy ? 'Đang lưu…' : original ? 'Lưu thay đổi' : 'Tạo đơn xuất'}
          </PrimaryButton>
        </DialogFooter>
      }
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {options.skus.error && (
        <WorkflowFeedback error={options.skus.error} onRetry={() => void options.skus.reload()} />
      )}

      {!can(PERMISSION.SKU.READ) && <p role="alert">Cần quyền xem SKU để chọn mặt hàng.</p>}

      {options.skus.loading && <p>Đang tải SKU…</p>}

      {options.skus.data && options.activeSkus.length === 0 && (
        <p className="text-sm">Chưa có SKU đang hoạt động để tạo đơn. Kiểm tra danh mục SKU.</p>
      )}

      <fieldset disabled={f.busy || !ready} className="space-y-3">
        <FormStep index={0}>
          {warehouseField}
          <TextField
            label="Mã đơn xuất"
            required
            disabled={Boolean(original)}
            maxLength={100}
            value={f.form.orderNo}
            onValueChange={(v) => f.set('orderNo', v)}
          />
          {orderFields('customer')}
        </FormStep>
        <FormStep index={1}>{orderFields('products')}</FormStep>
        <FormStep index={2}>
          {orderFields('schedule')}

          <TextField
            label="Ghi chú"
            maxLength={2000}
            value={f.form.note}
            onValueChange={(v) => f.set('note', v)}
          />
          <div className="rounded border bg-muted/20 p-3 text-sm">
            <p>
              <strong>{f.form.orderNo}</strong> · {f.form.customerName}
            </p>
            <p>{f.form.shippingAddress}</p>
            <p className="mt-1">{f.lines.length} mặt hàng · Kiểm tra số lượng trước khi lưu.</p>
            <ul className="mt-2 space-y-1">
              {f.lines.map((line) => (
                <li key={line.key}>
                  {options.activeSkus.find((sku) => String(sku.id) === line.skuId)?.name} ·{' '}
                  {line.quantity}{' '}
                  {line.uomLabel ||
                    (line.uomId
                      ? fixedSkuUnits(
                          options.activeSkus.find((sku) => String(sku.id) === line.skuId)
                        ).find((u) => u.uomId === line.uomId)
                      : baseSkuUnit(options.activeSkus.find((sku) => String(sku.id) === line.skuId))
                    )?.code}{' '}
                  · Đơn giá: {line.unitPrice} · Còn hạn tối thiểu:{' '}
                  {line.minimumShelfLifeDays?.trim() || '2'} ngày
                </li>
              ))}
            </ul>
          </div>
        </FormStep>
      </fieldset>
      {f.error && <WorkflowFeedback error={f.error} />}
    </FormDialogContent>
  );
}
