'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { Card } from '@/components/ui/card';
import { LineItemsSection } from '@/components/common/line-items-section';
import { LineItemCard } from '@/components/common/line-item-card';
import { Button } from '@/components/ui/button';
import { DateTimeInput } from '@/components/ui/datetime-input';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { FormStep } from '@/components/ui/form-steps';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { FormField } from '@/components/ui/form-field';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Textarea } from '@/components/ui/textarea';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useCreateInbound } from '@/features/inbound/hooks/use-create-inbound';
import type { InboundChoice, Receipt } from '@/features/inbound/types/inbound.types';
import { getExpiryWarning } from '@/features/inbound/utils/expiry-warning';
import { Plus, Warehouse } from 'lucide-react';

interface CreateInboundButtonProps {
  suppliers: InboundChoice[];
  warehouseId: string;
  onCreated: (receipt: Receipt) => void;
  className?: string;
}

export function CreateInboundButton({
  suppliers,
  warehouseId,
  onCreated,
  className,
}: CreateInboundButtonProps) {
  const form = useCreateInbound({ warehouseId, onCreated });
  const { warehouses } = useWmsSession();
  const warehouseName = warehouses.find((warehouse) => warehouse.id === warehouseId)?.name;
  return (
    <>
      <PrimaryButton
        className={className}
        disabled={!form.canCreate}
        title={
          !form.canCreate
            ? 'Chọn một kho cụ thể ở bộ chọn kho trên header và cần quyền tạo phiếu nhập'
            : undefined
        }
        onClick={() => form.setOpen(true)}
      >
        <Plus aria-hidden="true" className="size-4" /> Tạo phiếu nhập
      </PrimaryButton>
      <Dialog
        open={form.open}
        onOpenChange={(open) => {
          if (!form.submitting) form.setOpen(open);
        }}
      >
        <FormDialogContent
          className="max-w-4xl"
          busy={form.submitting}
          onCancel={() => form.setOpen(false)}
          steps={form.steps}
          header={
            <DialogHeader>
              <DialogTitle>Tạo phiếu nhập kho</DialogTitle>
              <DialogDescription>
                Chọn nhà cung cấp và mặt hàng. Phiếu được tạo ở trạng thái bản nháp.
              </DialogDescription>
            </DialogHeader>
          }
          onSubmit={(event) => {
            event.preventDefault();
            if (form.canSubmit && !form.loadingOptions) void form.submit();
          }}
          footer={
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[#647068]" role="status">
                {form.lines.length} dòng hàng ·{' '}
                {form.canSubmit ? 'Sẵn sàng tạo phiếu' : 'Điền đủ các trường có dấu *'}
              </p>
              <DialogFooter>
                <Button
                  variant="outline"
                  type="button"
                  disabled={form.submitting}
                  onClick={() => form.setOpen(false)}
                >
                  Hủy
                </Button>
                <PrimaryButton
                  type="submit"
                  disabled={
                    form.submitting || !form.canCreate || form.loadingOptions || !form.canSubmit
                  }
                >
                  {form.submitting ? 'Đang tạo…' : 'Tạo phiếu nhập'}
                </PrimaryButton>
              </DialogFooter>
            </div>
          }
        >
          <fieldset disabled={form.submitting} className="min-w-0 space-y-3">
            <FormStep index={0}>
              <section aria-labelledby="inbound-document-heading" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    id="inbound-document-heading"
                    className="text-sm font-semibold text-[#26332B]"
                  >
                    Thông tin phiếu
                  </h3>
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-[#E7F4ED] px-2.5 py-1 text-xs text-[#21744F]">
                    <Warehouse aria-hidden="true" className="size-3.5 shrink-0" />
                    <span className="min-w-0 break-words">
                      Kho nhận: {warehouseName ?? warehouseId}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <SelectField
                    label="Nhà cung cấp"
                    required
                    value={form.supplierId}
                    placeholder="Chọn nhà cung cấp"
                    onValueChange={form.changeSupplier}
                    options={suppliers.map((supplier) => ({
                      value: String(supplier.id),
                      label: `${supplier.code} · ${supplier.name}`,
                    }))}
                  />
                  <TextField
                    label="Mã phiếu"
                    value={form.receiptNo}
                    maxLength={100}
                    onValueChange={form.setReceiptNo}
                    placeholder="Để trống để tự tạo mã"
                  />
                </div>
                <Card as="details" className="px-3 py-2.5">
                  <summary className="cursor-pointer text-sm font-medium text-[#647068]">
                    Ghi chú chung <span className="font-normal">(tùy chọn)</span>
                  </summary>
                  <FormField label="Nội dung ghi chú" className="mt-3">
                    <Textarea
                      rows={2}
                      value={form.note}
                      onChange={(event) => form.setNote(event.target.value)}
                      className="mt-1.5 min-h-16"
                      placeholder="Thông tin thêm cho phiếu nhập…"
                    />
                  </FormField>
                </Card>
              </section>
            </FormStep>
            <FormStep index={1}>
              <LineItemsSection
                count={form.lines.length}
                onAdd={form.addLine}
                disabled={
                  form.submitting ||
                  !form.supplierId ||
                  form.loadingOptions ||
                  form.options.length === 0
                }
              >
                {!form.supplierId && (
                  <p className="text-xs text-[#77827B]">
                    Chọn nhà cung cấp trước để xem các SKU đã liên kết.
                  </p>
                )}
                {form.loadingOptions && (
                  <p role="status" className="text-sm text-[#77827B]">
                    Đang tải SKU của nhà cung cấp…
                  </p>
                )}
                {form.supplierId && !form.loadingOptions && form.options.length === 0 && (
                  <p className="rounded-lg bg-[#FFF4E9] p-3 text-sm text-[#9A552F]">
                    Nhà cung cấp chưa có SKU đang liên kết. Hãy thiết lập bảng giá nhập trước.
                  </p>
                )}
                {form.lines.map((line, index) => {
                  const expiryWarning = getExpiryWarning(line.expiryDate);
                  const selectedSku = form.options.find(
                    (option) => String(option.skuId) === line.skuId
                  );
                  return (
                    <LineItemCard
                      key={line.key}
                      number={index + 1}
                      removeDisabled={form.lines.length === 1}
                      onRemove={() => form.removeLine(line.key)}
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
                        <SelectField
                          label="Mặt hàng"
                          labelClassName="min-w-0 sm:col-span-2 lg:col-span-1"
                          required
                          value={line.skuId}
                          placeholder="Chọn mặt hàng"
                          disabled={
                            !form.supplierId || form.loadingOptions || form.options.length === 0
                          }
                          onValueChange={(skuId) => form.updateLine(line.key, { skuId, uomId: '' })}
                          options={form.options.map((option) => ({
                            value: String(option.skuId),
                            label: `${option.skuCode} · ${option.skuName}`,
                          }))}
                        />
                        <SelectField
                          label="Đơn vị"
                          labelClassName="min-w-0"
                          required
                          value={line.uomId}
                          placeholder="Chọn đơn vị"
                          disabled={!selectedSku}
                          onValueChange={(uomId) => form.updateLine(line.key, { uomId })}
                          options={
                            selectedSku?.uoms.map((uom) => ({
                              value: String(uom.id),
                              label: `${uom.code}${uom.isBase ? ' (cơ sở)' : ` × ${uom.factorToBase} cơ sở`}`,
                            })) ?? []
                          }
                        />
                        <TextField
                          label="Số lượng dự kiến"
                          required
                          type="number"
                          min="0.0001"
                          step="0.0001"
                          inputMode="decimal"
                          value={line.expectedQuantity}
                          onValueChange={(expectedQuantity) =>
                            form.updateLine(line.key, { expectedQuantity })
                          }
                          placeholder="Nhập số lượng"
                        />
                      </div>
                      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E1E6E3] pt-3 sm:grid-cols-3">
                        <TextField
                          label="Mã lô"
                          required={selectedSku?.isLotTracked}
                          value={line.lotNo}
                          maxLength={100}
                          onValueChange={(lotNo) => form.updateLine(line.key, { lotNo })}
                          placeholder="VD: LOT-20261005"
                        />
                        <FormField label="Ngày sản xuất">
                          <DateTimeInput
                            type="date"
                            value={line.manufacturedAt}
                            onChange={(event) =>
                              form.updateLine(line.key, { manufacturedAt: event.target.value })
                            }
                            className="mt-1.5 min-w-0 bg-white"
                          />
                        </FormField>
                        <FormField label="Hạn sử dụng" required={selectedSku?.isExpiryTracked}>
                          <DateTimeInput
                            type="date"
                            required={selectedSku?.isExpiryTracked}
                            value={line.expiryDate}
                            onChange={(event) =>
                              form.updateLine(line.key, { expiryDate: event.target.value })
                            }
                            className="mt-1.5 min-w-0 bg-white"
                          />
                        </FormField>
                      </div>
                      {expiryWarning && (
                        <p
                          role="status"
                          className={`mt-3 rounded-md px-3 py-2 text-xs ${expiryWarning.type === 'expired' ? 'bg-[#FDF3F2] text-[#A33A2B]' : 'bg-[#FFFBEB] text-[#946318]'}`}
                        >
                          {expiryWarning.text}
                        </p>
                      )}
                      <details className="mt-3">
                        <summary className="cursor-pointer text-xs font-medium text-[#647068]">
                          Ghi chú dòng (tùy chọn)
                        </summary>
                        <FormField label={`Ghi chú dòng ${index + 1}`} className="mt-2">
                          <Textarea
                            rows={2}
                            value={line.note}
                            onChange={(event) =>
                              form.updateLine(line.key, { note: event.target.value })
                            }
                            className="mt-1.5 min-h-16 bg-white"
                          />
                        </FormField>
                      </details>
                    </LineItemCard>
                  );
                })}
              </LineItemsSection>
            </FormStep>
            <FormStep index={2}>
              <p className="text-sm">
                Kho nhận: <strong>{warehouseName ?? warehouseId}</strong>
              </p>
              <p className="text-sm">
                Nhà cung cấp:{' '}
                <strong>{suppliers.find((s) => String(s.id) === form.supplierId)?.name}</strong>
              </p>
              <p className="text-sm">Mã phiếu: {form.receiptNo || 'Tự tạo khi lưu'}</p>
              <ul className="space-y-2 text-sm">
                {form.lines.map((line) => (
                  <li key={line.key} className="rounded border p-2">
                    {form.options.find((o) => String(o.skuId) === line.skuId)?.skuName} ·{' '}
                    {line.expectedQuantity}{' '}
                    {
                      form.options
                        .find((o) => String(o.skuId) === line.skuId)
                        ?.uoms.find((u) => String(u.id) === line.uomId)?.code
                    }
                    <span className="block text-xs text-muted-foreground">
                      Lô: {line.lotNo || 'Không theo lô'} · Hạn dùng:{' '}
                      {line.expiryDate || 'Không theo dõi'}
                    </span>
                  </li>
                ))}
              </ul>
              {form.note && <p className="whitespace-pre-wrap text-sm">Ghi chú: {form.note}</p>}
              <p className="text-xs text-muted-foreground">
                Phiếu được lưu dưới dạng bản nháp. Chọn bước phía trên để sửa thông tin.
              </p>
            </FormStep>
          </fieldset>
          {form.error && <WorkflowFeedback error={form.error} />}
        </FormDialogContent>
      </Dialog>
    </>
  );
}
