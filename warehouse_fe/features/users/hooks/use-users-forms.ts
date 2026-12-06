'use client';

import { useToastError } from '@/hooks/use-toast-error';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { showToastMessage } from '@/lib/toast-message';
import { PERMISSION, EMPTY_ASSIGNMENT, EMPTY_USER } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import type { AssignmentForm, UserForm } from '@/features/users/schemas/users';
import { assignmentSchema, userSchema } from '@/features/users/schemas/users';
import { userManagementService } from '@/features/users/services/user-management.service';
import type { ManagedUser, Role } from '@/features/users/types/user-management.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useEffect, useRef, useState } from 'react';
import { useRoleGrantAccess, useUserManagementAccess } from './use-user-management-access';
import { useAuthStore } from '@/stores/auth.store';

function initialRoleForm(
  roles: Role[],
  permission: (role: string, warehouseId: string) => boolean
) {
  const actor = useAuthStore.getState().user;
  const scopes = Array.from(
    new Set(actor?.assignments.map((assignment) => assignment.warehouseId ?? '') ?? [])
  );
  for (const warehouseId of scopes) {
    const role = roles.find((role) => role.isActive && permission(role.code, warehouseId));
    if (role) return { role: role.code, warehouseId };
  }
  return { ...EMPTY_ASSIGNMENT };
}

export function useRolePermissions(roles: Role[], selectedCode: string) {
  const selectedRole = roles.find((role) => role.code === selectedCode) ?? roles[0];

  const hasPermission = (code: string) =>
    selectedRole?.permissions.some((item) => item.code === code) ?? false;
  return { selectedRole, hasPermission };
}

export function useCreateUserForm({
  open,
  roles,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  roles: Role[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can } = useWmsSession();
  const canAssign = useRoleGrantAccess(PERMISSION.USER.CREATE);
  const [form, setForm] = useState<UserForm>(EMPTY_USER);
  const [message, setMessage] = useToastError(null);
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  const initialized = useRef(false);
  useEffect(() => {
    if (!open) {
      initialized.current = false;
      return;
    }
    if (initialized.current) return;
    const timer = window.setTimeout(() => {
      initialized.current = true;
      setForm({ ...EMPTY_USER, ...initialRoleForm(roles, canAssign) });
      setMessage(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, roles, canAssign, setMessage]);
  const submit = async () => {
    if (!can(PERMISSION.USER.CREATE) || pending.current) return;
    const parsed = userSchema.safeParse(form);
    if (!parsed.success)
      return setMessage(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.');
    if (
      !roles.some((role) => role.isActive && role.code === parsed.data.role) ||
      !canAssign(parsed.data.role, parsed.data.warehouseId)
    )
      return setMessage('Chỉ được gán vai trò thấp hơn cấp của bạn trong phạm vi kho được giao.');
    pending.current = true;
    setSubmitting(true);
    try {
      const value = parsed.data;
      await userManagementService.createUser({
        name: value.name,
        email: value.email,
        password: value.password,
        role: value.role,
        ...(value.warehouseId ? { warehouseId: Number(value.warehouseId) } : {}),
      });
      showToastMessage('success', 'Đã tạo người dùng.');
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setMessage(getWmsErrorMessage(err));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };
  return { can, canAssign, form, setForm, message, submitting, submit };
}

export function useRoleAssignmentForm({
  user,
  roles,
  onOpenChange,
  onSaved,
}: {
  user: ManagedUser | null;
  roles: Role[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const canManage = useUserManagementAccess(user);
  const confirm = useConfirmDialog();
  const canAssign = useRoleGrantAccess(PERMISSION.USER.UPDATE);
  const [form, setForm] = useState<AssignmentForm>(EMPTY_ASSIGNMENT);
  const [message, setMessage] = useToastError(null);
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  const initializedUser = useRef<string | null>(null);
  useEffect(() => {
    if (!user) {
      initializedUser.current = null;
      return;
    }
    const id = String(user.id);
    if (initializedUser.current === id) return;
    const timer = window.setTimeout(() => {
      initializedUser.current = id;
      setForm(initialRoleForm(roles, canAssign));
      setMessage(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user, roles, canAssign, setMessage]);
  const assign = async () => {
    if (!canManage(PERMISSION.USER.UPDATE) || pending.current) return;
    if (!user) return;
    const parsed = assignmentSchema.safeParse(form);
    if (!parsed.success)
      return setMessage(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.');
    if (
      !roles.some((role) => role.isActive && role.code === parsed.data.role) ||
      !canAssign(parsed.data.role, parsed.data.warehouseId)
    )
      return setMessage('Chỉ được gán vai trò thấp hơn cấp của bạn trong phạm vi kho được giao.');
    pending.current = true;
    setSubmitting(true);
    try {
      const value = parsed.data;
      await userManagementService.assignRole(user.id, {
        role: value.role,
        ...(value.warehouseId ? { warehouseId: Number(value.warehouseId) } : {}),
      });
      showToastMessage('success', 'Đã gán vai trò.');
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setMessage(getWmsErrorMessage(err));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };
  const revoke = async (id: string) => {
    if (!canManage(PERMISSION.USER.UPDATE) || pending.current) return;
    if (!user) return;
    pending.current = true;
    setSubmitting(true);
    try {
      if (
        !(await confirm('Thu hồi vai trò này?', {
          id: `revoke-role:${user.id}:${id}`,
          destructive: true,
          confirmLabel: 'Thu hồi vai trò',
        })) ||
        !canManage(PERMISSION.USER.UPDATE)
      )
        return;
      await userManagementService.revokeRole(user.id, id);
      showToastMessage('success', 'Đã thu hồi vai trò.');
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setMessage(getWmsErrorMessage(err));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };
  return { canManage, canAssign, form, setForm, message, submitting, assign, revoke };
}
