'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { PERMISSION } from '@/constants';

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
import { useLinkSkuForm } from '@/features/suppliers/hooks/use-suppliers-forms';
import type { Supplier } from '@/features/suppliers/types/supplier.types';
import { Link2, PackageSearch } from 'lucide-react';

export function LinkSkuDialog({
  supplier,
  skus,
  onOpenChange,
  onSaved,
}: {
  supplier: Supplier | null;
  skus: Sku[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can, form, setForm, message, submitting, submit } = useLinkSkuForm({
    supplier,
    onOpenChange,
    onSaved,
  });
  return (
    <Dialog open={Boolean(supplier)} onOpenChange={onOpenChange}>
      <FormDialogContent
        className="max-w-lg"
        header={
          <DialogHeader>
            <span className="grid size-10 place-items-center rounded-lg bg-[#E8F0FB] text-[#2563A8]">
              <Link2 className="size-5" />
            </span>
            <DialogTitle>Liên kết SKU</DialogTitle>
            <DialogDescription>Gán SKU cho {supplier?.name}.</DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <PrimaryButton
              disabled={submitting || !can(PERMISSION.SUPPLIER.CREATE)}
              onClick={() => void submit()}
            >
              <PackageSearch className="size-4" />
              {submitting ? 'Đang liên kết…' : 'Liên kết SKU'}
            </PrimaryButton>
          </DialogFooter>
        }
      >
        <div className="space-y-3">
          <SelectField
            label="SKU"
            required
            value={form.skuId}
            placeholder="Chọn mặt hàng"
            onValueChange={(skuId) => setForm((current) => ({ ...current, skuId }))}
            options={skus.map((sku) => ({
              value: String(sku.id),
              label: `${sku.skuCode} · ${sku.name}`,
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
          <label className="inline-flex items-center gap-2 text-sm text-[#425047]">
            <Checkbox
              checked={form.isPreferred}
              onChange={(event) =>
                setForm((current) => ({ ...current, isPreferred: event.target.checked }))
              }
            />
            Nhà cung cấp ưu tiên
          </label>
        </div>
        {message && <WorkflowFeedback error={message} />}
      </FormDialogContent>
    </Dialog>
  );
}
