'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { RECORD_STATUS, STATUS_LABEL, PERMISSION } from '@/constants';

import { FormDialogContent } from '@/components/ui/form-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import type { Sku } from '@/features/master-data/types/master-data.types';
import { usePriceForm } from '@/features/suppliers/hooks/use-suppliers-forms';
import type { PriceForm } from '@/features/suppliers/schemas/suppliers';
import type { SkuSupplier, Supplier } from '@/features/suppliers/types/supplier.types';
import { BadgeDollarSign } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function PriceFormDialog({
  open,
  price,
  suppliers,
  skus,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  price: SkuSupplier | null;
  suppliers: Supplier[];
  skus: Sku[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can, form, setForm, message, submitting, submit } = usePriceForm({
    open,
    price,
    onOpenChange,
    onSaved,
  });
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormDialogContent
        className="max-w-lg"
        header={
          <DialogHeader>
            <span className="grid size-10 place-items-center rounded-lg bg-[#FFF0D4] text-[#D97742]">
              <BadgeDollarSign className="size-5" />
            </span>
            <DialogTitle>{t(price ? 'Chỉnh sửa giá nhập' : 'Thêm giá nhập')}</DialogTitle>
            <DialogDescription>
              {t('Thiết lập giá nhập và nguồn cung ưu tiên cho SKU.')}
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t('Hủy')}
            </Button>
            <PrimaryButton
              disabled={
                submitting || !can(price ? PERMISSION.SUPPLIER.UPDATE : PERMISSION.SUPPLIER.CREATE)
              }
              onClick={() => void submit()}
            >
              {submitting ? t('Đang lưu…') : t(price ? 'Lưu thay đổi' : 'Thêm giá nhập')}
            </PrimaryButton>
          </DialogFooter>
        }
      >
        <div className="space-y-3">
          <SelectField
            className="disabled:bg-[#F3F5F4] disabled:text-[#879189]"
            label="SKU"
            required={!price}
            value={form.skuId}
            placeholder="Chọn mặt hàng"
            disabled={Boolean(price)}
            onValueChange={(skuId) => setForm((current) => ({ ...current, skuId }))}
            options={skus.map((sku) => ({
              value: String(sku.id),
              label: `${sku.skuCode} · ${sku.name}`,
            }))}
          />
          <SelectField
            className="disabled:bg-[#F3F5F4] disabled:text-[#879189]"
            label="Nhà cung cấp"
            required={!price}
            value={form.supplierId}
            placeholder="Chọn nhà cung cấp"
            disabled={Boolean(price)}
            onValueChange={(supplierId) => setForm((current) => ({ ...current, supplierId }))}
            options={suppliers.map((supplier) => ({
              value: String(supplier.id),
              label: `${supplier.code} · ${supplier.name}`,
            }))}
          />
          <TextField
            label="Mã SKU phía nhà cung cấp"
            value={form.supplierSkuCode}
            onValueChange={(supplierSkuCode) =>
              setForm((current) => ({ ...current, supplierSkuCode }))
            }
          />
          <TextField
            min={0}
            label="Giá nhập (VND)"
            required
            type="number"
            value={form.purchasePrice}
            onValueChange={(purchasePrice) => setForm((current) => ({ ...current, purchasePrice }))}
          />
          {price && (
            <SelectField
              label="Trạng thái"
              required
              value={form.status}
              onValueChange={(status) =>
                setForm((current) => ({
                  ...current,
                  status: status as PriceForm['status'],
                }))
              }
              options={[
                { value: RECORD_STATUS.ACTIVE, label: STATUS_LABEL.ACTIVE },
                { value: RECORD_STATUS.INACTIVE, label: STATUS_LABEL.INACTIVE },
              ]}
            />
          )}
          <label className="inline-flex items-center gap-2 text-sm text-[#425047]">
            <Checkbox
              checked={form.isPreferred}
              onChange={(event) =>
                setForm((current) => ({ ...current, isPreferred: event.target.checked }))
              }
            />
            {t('Nhà cung cấp ưu tiên')}
          </label>
        </div>
        {message && <WorkflowFeedback error={message} />}
      </FormDialogContent>
    </Dialog>
  );
}
