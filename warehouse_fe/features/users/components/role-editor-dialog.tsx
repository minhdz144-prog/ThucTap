'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { FormField } from '@/components/ui/form-field';
import { Card } from '@/components/ui/card';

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
import { TextField } from '@/components/ui/fields';
import { Input } from '@/components/ui/input';
import { PrimaryButton } from '@/components/ui/primary-button';
import { RequiredMark } from '@/components/ui/required-mark';
import { Textarea } from '@/components/ui/textarea';
import { RolePermissionEditor } from '@/features/users/components/role-permission-editor';
import { useRoleEditor } from '@/features/users/hooks/use-role-editor';
import type { Permission, Role } from '@/features/users/types/user-management.types';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { PERMISSION } from '@/constants';

interface RoleEditorDialogProps {
  open: boolean;
  role: Role | null;
  permissions: Permission[];
  onOpenChange: (open: boolean) => void;
  onSaved: (role: Role) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function RoleEditorDialog(props: RoleEditorDialogProps) {
  const { open, role, permissions, onOpenChange } = props;
  const { form, setForm, message, submitting, togglePermission, submit, remove, can } =
    useRoleEditor(props);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(value) => !submitting && onOpenChange(value)}>
      <FormDialogContent
        className="max-w-3xl"
        header={
          <DialogHeader>
            <span className="grid size-10 place-items-center rounded-lg bg-[#E7F4ED] text-[#21744F]">
              <ShieldCheck className="size-5" />
            </span>
            <DialogTitle>{role ? 'Chỉnh sửa vai trò' : 'Thêm vai trò'}</DialogTitle>
            <DialogDescription>
              {role
                ? 'Cập nhật thông tin và các quyền được cấp cho vai trò.'
                : 'Tạo vai trò mới và chọn các quyền cần cấp.'}
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            {role && can(PERMISSION.USER.UPDATE) && (
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setConfirmDelete(true)}
              >
                Ngừng vai trò
              </Button>
            )}

            <Button
              variant="outline"
              type="button"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
              className="flex-1 disabled:opacity-50 sm:flex-none"
            >
              Hủy
            </Button>

            <PrimaryButton
              type="submit"
              className="flex-1 sm:flex-none"
              disabled={submitting || (!role && permissions.length === 0)}
            >
              {submitting ? 'Đang lưu…' : role ? 'Lưu thay đổi' : 'Tạo vai trò'}
            </PrimaryButton>
          </DialogFooter>
        }
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            className="block text-sm font-medium text-[#354239]"
            label={<>Mã vai trò{!role && <RequiredMark />}</>}
          >
            <Input
              required={!role}
              value={form.code}
              onChange={(event) =>
                setForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))
              }
              disabled={Boolean(role)}
              maxLength={50}
              className="mt-1.5 disabled:bg-[#F2F4F2]"
            />
          </FormField>
          <TextField
            label="Tên vai trò"
            required
            value={form.name}
            onValueChange={(name) => setForm((current) => ({ ...current, name }))}
          />
        </div>
        <FormField className="block text-sm font-medium text-[#354239]" label={<>Mô tả</>}>
          <Textarea
            value={form.description}
            onChange={(event) =>
              setForm((current) => ({ ...current, description: event.target.value }))
            }
            maxLength={2000}
            className="mt-1.5"
          />
        </FormField>
        {role && (
          <label className="flex items-center gap-2 text-sm font-medium text-[#354239]">
            <Checkbox
              checked={form.isActive}
              onChange={(event) =>
                setForm((current) => ({ ...current, isActive: event.target.checked }))
              }
            />
            Vai trò đang hoạt động
          </label>
        )}
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-[#354239]">
            Quyền được cấp ({form.permissionCodes.length})
          </legend>
          <RolePermissionEditor
            permissions={permissions}
            permissionCodes={form.permissionCodes}
            onTogglePermission={togglePermission}
            disabled={submitting}
          />
        </fieldset>
        {message && <WorkflowFeedback error={message} />}
        {confirmDelete && role && (
          <Card role="alert" className="space-y-2 p-3">
            <p>
              Ngừng vai trò {role.name}? Backend sẽ từ chối nếu vai trò còn được gán cho người dùng
              đang hoạt động.
            </p>
            <Button type="button" disabled={submitting} onClick={() => void remove()}>
              Đồng ý
            </Button>{' '}
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setConfirmDelete(false)}
            >
              Quay lại
            </Button>
          </Card>
        )}
      </FormDialogContent>
    </Dialog>
  );
}
