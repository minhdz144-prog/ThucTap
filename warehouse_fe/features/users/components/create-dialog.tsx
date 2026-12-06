'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { PERMISSION } from '@/constants';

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
import { useCreateUserForm } from '@/features/users/hooks/use-users-forms';
import type { Role, Warehouse } from '@/features/users/types/user-management.types';
import { UserRound } from 'lucide-react';

export function CreateDialog({
  open,
  roles,
  warehouses,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  roles: Role[];
  warehouses: Warehouse[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can, canAssign, form, setForm, message, submitting, submit } = useCreateUserForm({
    open,
    roles,
    onOpenChange,
    onSaved,
  });
  const availableRoles = roles.filter(
    (role) => role.isActive && canAssign(role.code, form.warehouseId)
  );
  const canAssignInWarehouse = (warehouseId: string) =>
    roles.some((role) => role.isActive && canAssign(role.code, warehouseId));
  const changeWarehouse = (warehouseId: string) =>
    setForm((current) => ({
      ...current,
      warehouseId,
      role: canAssign(current.role, warehouseId)
        ? current.role
        : (roles.find((role) => role.isActive && canAssign(role.code, warehouseId))?.code ?? ''),
    }));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormDialogContent
        className="max-w-lg"
        header={
          <DialogHeader>
            <span className="grid size-10 place-items-center rounded-lg bg-[#E7F4ED] text-[#21744F]">
              <UserRound className="size-5" />
            </span>
            <DialogTitle>Thêm người dùng</DialogTitle>
            <DialogDescription>
              Tài khoản mới được tạo cùng vai trò và phạm vi kho ban đầu.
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
                !can(PERMISSION.USER.CREATE) ||
                !canAssign(form.role, form.warehouseId)
              }
              onClick={() => void submit()}
            >
              {submitting ? 'Đang tạo…' : 'Tạo người dùng'}
            </PrimaryButton>
          </DialogFooter>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Họ và tên"
            required
            value={form.name}
            onValueChange={(name) => setForm((current) => ({ ...current, name }))}
          />
          <TextField
            label="Email"
            required
            value={form.email}
            onValueChange={(email) => setForm((current) => ({ ...current, email }))}
          />
          <TextField
            label="Mật khẩu"
            required
            type="password"
            value={form.password}
            onValueChange={(password) => setForm((current) => ({ ...current, password }))}
          />
          <SelectField
            label="Vai trò"
            required
            value={form.role}
            onValueChange={(role) => setForm((current) => ({ ...current, role }))}
            options={availableRoles.map((role) => ({ value: role.code, label: role.name }))}
          />
          <SelectField
            label="Kho áp dụng"
            value={form.warehouseId}
            onValueChange={changeWarehouse}
            options={[
              ...(canAssignInWarehouse('') ? [{ value: '', label: 'Toàn hệ thống' }] : []),
              ...warehouses
                .filter((warehouse) => canAssignInWarehouse(String(warehouse.id)))
                .map((warehouse) => ({
                  value: String(warehouse.id),
                  label: warehouse.name,
                })),
            ]}
          />
        </div>
        {message && <WorkflowFeedback error={message} />}
      </FormDialogContent>
    </Dialog>
  );
}
