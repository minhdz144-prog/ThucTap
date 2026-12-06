'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { FormField } from '@/components/ui/form-field';

import { RECORD_STATUS, STATUS_LABEL, PERMISSION } from '@/constants';

import { FormDialogContent } from '@/components/ui/form-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Textarea } from '@/components/ui/textarea';
import { useSupplierForm } from '@/features/suppliers/hooks/use-suppliers-forms';
import type { Supplier } from '@/features/suppliers/types/supplier.types';
import { Building2 } from 'lucide-react';

export function SupplierFormDialog({
  open,
  supplier = null,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  supplier?: Supplier | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can, form, update, message, submitting, submit } = useSupplierForm({
    open,
    supplier,
    onOpenChange,
    onSaved,
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormDialogContent
        className="max-w-2xl"
        header={
          <DialogHeader>
            <span className="grid size-10 place-items-center rounded-lg bg-[#E7F4ED] text-[#21744F]">
              <Building2 className="size-5" />
            </span>
            <DialogTitle>{supplier ? 'Chỉnh sửa nhà cung cấp' : 'Thêm nhà cung cấp'}</DialogTitle>
            <DialogDescription>
              {supplier
                ? 'Cập nhật hồ sơ nhà cung cấp trong danh mục dùng chung.'
                : 'Tạo hồ sơ nhà cung cấp mới trong danh mục dùng chung.'}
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
                !can(supplier ? PERMISSION.SUPPLIER.UPDATE : PERMISSION.SUPPLIER.CREATE)
              }
              onClick={() => void submit()}
            >
              {submitting ? 'Đang lưu…' : supplier ? 'Lưu thay đổi' : 'Tạo nhà cung cấp'}
            </PrimaryButton>
          </DialogFooter>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            className="disabled:bg-[#F3F5F4] disabled:text-[#879189]"
            label="Mã nhà cung cấp"
            required={!supplier}
            value={form.code}
            onValueChange={(value) => update('code', value)}
            disabled={Boolean(supplier)}
          />
          <TextField
            label="Tên nhà cung cấp"
            required
            value={form.name}
            onValueChange={(value) => update('name', value)}
          />
          <TextField
            label="Mã số thuế"
            value={form.taxCode}
            onValueChange={(value) => update('taxCode', value)}
          />
          <TextField
            label="Người liên hệ"
            value={form.contactName}
            onValueChange={(value) => update('contactName', value)}
          />
          <TextField
            label="Email"
            type="email"
            value={form.contactEmail}
            onValueChange={(value) => update('contactEmail', value)}
          />
          <TextField
            label="Số điện thoại"
            value={form.contactPhone}
            onValueChange={(value) => update('contactPhone', value)}
          />
          <FormField
            className="block text-sm font-medium text-[#354239] sm:col-span-2"
            label={<>Địa chỉ</>}
          >
            <Textarea
              value={form.address}
              onChange={(event) => update('address', event.target.value)}
              className="mt-1.5"
            />
          </FormField>
          <SelectField
            label="Trạng thái"
            required
            value={form.status}
            onValueChange={(value) => update('status', value)}
            options={[
              { value: RECORD_STATUS.ACTIVE, label: STATUS_LABEL.ACTIVE },
              { value: RECORD_STATUS.INACTIVE, label: STATUS_LABEL.INACTIVE },
            ]}
          />
        </div>
        {message && <WorkflowFeedback error={message} />}
      </FormDialogContent>
    </Dialog>
  );
}
