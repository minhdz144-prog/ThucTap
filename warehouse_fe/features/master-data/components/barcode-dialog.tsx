'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { BARCODE_TYPE, PERMISSION } from '@/constants';

import { FormDialogContent } from '@/components/ui/form-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CheckboxField, SelectField, TextField } from '@/components/ui/fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useBarcodeDialogForm } from '@/features/master-data/hooks/use-master-data-forms';
import type { BarcodeType } from '@/features/master-data/schemas/master-data';

export function BarcodeDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const {
    can,
    form,
    setForm,
    message,
    submitting,
    submit,
    targets,
    selectedSku,
    loadingTargets,
    targetError,
    formatError,
  } = useBarcodeDialogForm({
    open,
    onOpenChange,
    onSaved,
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormDialogContent
        className="max-w-md"
        header={
          <DialogHeader>
            <DialogTitle>Thêm mã vạch</DialogTitle>
            <DialogDescription>
              Chọn mặt hàng và đơn vị tính của bao bì hoặc tem kho. Hệ thống tự xác định liên kết
              cần lưu.
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <PrimaryButton
              disabled={
                submitting ||
                loadingTargets ||
                !form.skuId ||
                !form.uomId ||
                !form.barcode ||
                Boolean(formatError) ||
                !can(PERMISSION.BARCODE.CREATE)
              }
              onClick={() => void submit()}
            >
              {submitting ? 'Đang tạo…' : 'Tạo mã vạch'}
            </PrimaryButton>
          </DialogFooter>
        }
      >
        <div className="space-y-3">
          <SelectField
            label="SKU"
            required
            value={form.skuId}
            placeholder={loadingTargets ? 'Đang tải SKU…' : 'Chọn mặt hàng'}
            disabled={loadingTargets || targets.length === 0}
            onValueChange={(skuId) => setForm((current) => ({ ...current, skuId, uomId: '' }))}
            options={targets.map((item) => ({
              value: String(item.skuId),
              label: `${item.skuCode} · ${item.skuName}`,
            }))}
          />
          <SelectField
            label="Đơn vị tính"
            required
            value={form.uomId}
            placeholder="Chọn đơn vị tính"
            disabled={!selectedSku}
            onValueChange={(uomId) => setForm((current) => ({ ...current, uomId }))}
            options={
              selectedSku?.units.map((unit) => ({
                value: String(unit.uomId),
                label: `${unit.uomCode} · ${unit.uomName}${unit.isBase ? ' (cơ sở)' : ''}`,
              })) ?? []
            }
          />
          {!loadingTargets && !targetError && targets.length === 0 && (
            <p className="text-xs text-[#77827B]">Chưa có SKU hoạt động với đơn vị tính hợp lệ.</p>
          )}
          {targetError && <WorkflowFeedback error={targetError} />}
          <TextField
            label="Giá trị mã vạch"
            required
            value={form.barcode}
            onValueChange={(value) => setForm((current) => ({ ...current, barcode: value }))}
          />
          <p className="text-xs text-[#77827B]">
            {form.barcodeType === BARCODE_TYPE.EAN13
              ? 'EAN13: 13 chữ số, chữ số cuối là số kiểm tra.'
              : form.barcodeType === BARCODE_TYPE.CODE128
                ? 'CODE128: chữ, số và ký hiệu ASCII dùng trên tem kho.'
                : 'QR: văn bản hoặc URL, tối đa 100 ký tự.'}
          </p>
          {formatError && (
            <p role="alert" className="text-xs text-[#A33A2B]">
              {formatError}
            </p>
          )}
          <SelectField
            label="Loại mã vạch"
            required
            value={form.barcodeType}
            onValueChange={(value) =>
              setForm((current) => ({ ...current, barcodeType: value as BarcodeType }))
            }
            options={[
              { value: BARCODE_TYPE.EAN13, label: 'EAN13 · bao bì bán lẻ' },
              { value: BARCODE_TYPE.CODE128, label: 'CODE128 · tem kho' },
              { value: BARCODE_TYPE.QR, label: 'QR · văn bản hoặc URL' },
            ]}
          />
          <CheckboxField
            label="Mã vạch chính"
            checked={form.isPrimary}
            onCheckedChange={(value) => setForm((current) => ({ ...current, isPrimary: value }))}
          />
        </div>
        {message && <WorkflowFeedback error={message} />}
      </FormDialogContent>
    </Dialog>
  );
}
