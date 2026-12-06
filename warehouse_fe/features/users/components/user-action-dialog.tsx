'use client';

import { type ReactNode, useState } from 'react';
import { Eye, Pencil, LockKeyhole, LockKeyholeOpen, Trash2 } from 'lucide-react';
import { PERMISSION, ACTION_OUTCOME } from '@/constants';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/fields';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useUserAccount, accountForm } from '../hooks/use-user-account';
import type {
  ManagedUser,
  Role,
  Warehouse,
  UserAccountSelection,
} from '../types/user-management.types';
import { UserDetails, UserIdentity } from './user-details';
import { UserRoleEditor } from './user-role-editor';

interface UserActionDialogProps {
  selection: UserAccountSelection | null;
  roles: Role[];
  warehouses: Warehouse[];
  onClose: () => void;
  onSaved: () => void;
}

export function UserActionDialog(props: UserActionDialogProps) {
  const { user } = useWmsSession();
  if (!props.selection) return null;
  return (
    <UserActionDialogContent
      key={`${user.id}:${props.selection.user.id}:${props.selection.action}`}
      {...props}
      selection={props.selection}
    />
  );
}

function UserActionDialogContent({
  selection,
  roles,
  warehouses,
  onClose,
  onSaved,
}: Omit<UserActionDialogProps, 'selection'> & { selection: UserAccountSelection }) {
  const a = useUserAccount(selection.user.id, onSaved, onClose);
  const user = a.r.data;
  const action = selection.action;
  const unlock = action === 'unlock';
  const config =
    action === 'view'
      ? { title: 'Thông tin người dùng', icon: Eye }
      : action === 'edit'
        ? { title: 'Chỉnh sửa người dùng', icon: Pencil }
        : action === 'delete'
          ? { title: 'Xóa tài khoản', icon: Trash2 }
          : {
              title: unlock ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
              icon: unlock ? LockKeyholeOpen : LockKeyhole,
            };
  const Icon = config.icon;
  const header = (
    <DialogHeader>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#E7F4ED] text-[#21744F]">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <DialogTitle>{config.title}</DialogTitle>
          <DialogDescription className="mt-1 break-words">
            {selection.user.fullName}
          </DialogDescription>
        </div>
      </div>
    </DialogHeader>
  );
  const feedback = (
    <WorkflowFeedback
      loading={a.r.loading}
      error={a.error || a.r.error}
      success={a.success}
      onRetry={() => void a.r.reload()}
    />
  );
  const canMutate =
    action !== 'view' &&
    a.canManage(action === 'delete' ? PERMISSION.USER.DELETE : PERMISSION.USER.UPDATE);
  async function confirm() {
    const result = await (action === 'delete' ? a.remove() : unlock ? a.unlock() : a.lock());
    if (result === ACTION_OUTCOME.SAVED) onClose();
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !a.busy) onClose();
      }}
    >
      {action === 'edit' && user && canMutate ? (
        <UserEditContent
          key={JSON.stringify(user)}
          user={user}
          a={a}
          roles={roles}
          warehouses={warehouses}
          onClose={onClose}
          onSaved={onSaved}
          header={header}
        />
      ) : (
        <FormDialogContent
          className={action === 'view' ? 'max-w-2xl' : 'max-w-lg'}
          header={header}
          footer={
            <DialogFooter>
              <Button variant="outline" disabled={a.busy} onClick={onClose}>
                {action === 'view' ? 'Đóng' : 'Hủy'}
              </Button>
              {(action === 'lock' || action === 'unlock' || action === 'delete') && canMutate && (
                <Button
                  variant={action === 'delete' ? 'dangerOutline' : 'primary'}
                  disabled={a.busy || a.r.loading}
                  onClick={() => void confirm()}
                >
                  <Icon className="size-4" />
                  {a.busy ? 'Đang xử lý…' : config.title}
                </Button>
              )}
            </DialogFooter>
          }
        >
          {feedback}
          {user &&
            (action === 'view' ? (
              <UserDetails user={user} roles={roles} />
            ) : (
              <>
                <UserIdentity user={user} />
                {!canMutate ? (
                  <p role="alert" className="text-sm text-[#A33A2B]">
                    Bạn không có quyền thực hiện thao tác này với tài khoản đã chọn.
                  </p>
                ) : (
                  <p className="text-sm leading-6 text-[#647068]">
                    {action === 'delete'
                      ? 'Xác nhận xóa tài khoản này? Người dùng sẽ không còn truy cập được hệ thống.'
                      : unlock
                        ? 'Mở khóa để người dùng có thể đăng nhập trở lại.'
                        : 'Người dùng sẽ bị đăng xuất và không thể đăng nhập cho đến khi tài khoản được mở khóa.'}
                  </p>
                )}
              </>
            ))}
        </FormDialogContent>
      )}
    </Dialog>
  );
}

function UserEditContent({
  user,
  a,
  roles,
  warehouses,
  header,
  onClose,
  onSaved,
}: {
  user: ManagedUser;
  a: ReturnType<typeof useUserAccount>;
  roles: Role[];
  warehouses: Warehouse[];
  header: ReactNode;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(() => accountForm(user));
  const set = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  return (
    <FormDialogContent
      className="max-w-2xl"
      header={header}
      onSubmit={(event) => {
        event.preventDefault();
        void a.save(form).then((result) => {
          if (result === ACTION_OUTCOME.SAVED) onClose();
        });
      }}
      footer={
        <DialogFooter>
          <Button variant="outline" disabled={a.busy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={a.busy || !a.canManage(PERMISSION.USER.UPDATE)}>
            {a.busy ? 'Đang lưu…' : 'Lưu thay đổi'}
          </Button>
        </DialogFooter>
      }
    >
      <WorkflowFeedback error={a.error} success={a.success} />
      <UserIdentity user={user} />
      <fieldset disabled={a.busy} className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Họ tên"
          required
          value={form.name}
          onValueChange={(value) => set('name', value)}
        />
        <TextField
          label="Email"
          type="email"
          disabled
          value={form.email}
          onValueChange={(value) => set('email', value)}
        />
        <TextField
          label="Điện thoại"
          value={form.phone}
          onValueChange={(value) => set('phone', value)}
        />
        <TextField
          label="Mật khẩu mới"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onValueChange={(value) => set('password', value)}
        />
      </fieldset>
      <p className="text-xs text-[#77827B]">
        Bỏ trống mật khẩu mới để giữ nguyên mật khẩu hiện tại.
      </p>
      <UserRoleEditor
        user={user}
        roles={roles.filter((role) => role.isActive)}
        warehouses={warehouses}
        onClose={onClose}
        onSaved={onSaved}
        disabled={a.busy}
      />
    </FormDialogContent>
  );
}
