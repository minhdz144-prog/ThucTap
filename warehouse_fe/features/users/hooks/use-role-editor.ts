'use client';

import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import { PERMISSION, EMPTY_ROLE } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import type { RoleForm } from '@/features/users/schemas/users';
import { roleFormSchema } from '@/features/users/schemas/users';
import { userManagementService } from '@/features/users/services/user-management.service';
import type { Permission, Role } from '@/features/users/types/user-management.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useEffect, useRef, useState } from 'react';

interface RoleEditorOptions {
  open: boolean;
  role: Role | null;
  permissions: Permission[];
  onOpenChange: (open: boolean) => void;
  onSaved: (role: Role) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function useRoleEditor({
  open,
  role,
  permissions,
  onOpenChange,
  onSaved,
  onRefresh,
}: RoleEditorOptions) {
  const { can } = useWmsSession();
  const [form, setForm] = useState<RoleForm>(EMPTY_ROLE);
  const [message, setMessage] = useToastError(null);
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  async function remove() {
    if (!role || pending.current || !can(PERMISSION.USER.UPDATE)) return;
    pending.current = true;
    setSubmitting(true);
    setMessage(null);
    try {
      await userManagementService.deleteRole(role.id);
      showToastMessage('success', 'Đã xóa vai trò.');
      await onRefresh();
      onOpenChange(false);
    } catch (e) {
      setMessage(getWmsErrorMessage(e));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!open) return;
      setForm(
        role
          ? {
              code: role.code,
              name: role.name,
              description: role.description ?? '',
              isActive: role.isActive,
              permissionCodes: role.permissions.map((permission) => permission.code),
            }
          : { ...EMPTY_ROLE, permissionCodes: [] }
      );
      setMessage(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, role, setMessage]);

  const togglePermission = (code: string) => {
    setForm((current) => ({
      ...current,
      permissionCodes: current.permissionCodes.includes(code)
        ? current.permissionCodes.filter((item) => item !== code)
        : [...current.permissionCodes, code],
    }));
  };

  const submit = async () => {
    if (
      pending.current ||
      submitting ||
      !can(PERMISSION.USER.UPDATE) ||
      (!role && !can(PERMISSION.USER.CREATE))
    )
      return;
    const parsed = roleFormSchema.safeParse(form);
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.');
      return;
    }
    const value = parsed.data;
    const availableCodes = new Set(permissions.map((permission) => permission.code));
    if (value.permissionCodes.some((code) => !availableCodes.has(code))) {
      setMessage('Danh sách quyền đã thay đổi. Vui lòng tải lại trang và chọn lại quyền.');
      return;
    }

    pending.current = true;
    setSubmitting(true);
    setMessage(null);
    let metadataSaved = false;
    try {
      let saved: Role;
      if (!role) {
        saved = await userManagementService.createRole({
          code: value.code,
          name: value.name,
          ...(value.description ? { description: value.description } : {}),
          permissionCodes: value.permissionCodes,
        });
      } else {
        saved = role;
        const description = value.description || null;
        const metadataChanged =
          value.name !== role.name ||
          description !== (role.description || null) ||
          value.isActive !== role.isActive;
        const oldCodes = role.permissions.map((permission) => permission.code);
        const permissionsChanged =
          value.permissionCodes.length !== oldCodes.length ||
          value.permissionCodes.some((code) => !oldCodes.includes(code));
        if (metadataChanged) {
          saved = await userManagementService.updateRole(role.id, {
            name: value.name,
            description,
            isActive: value.isActive,
          });
          metadataSaved = true;
        }
        if (permissionsChanged) {
          saved = await userManagementService.updateRolePermissions(role.id, value.permissionCodes);
        }
      }
      await onSaved(saved);
      onOpenChange(false);
    } catch (error) {
      if (metadataSaved) {
        await onRefresh();
        setMessage(
          `Thông tin vai trò đã lưu nhưng cập nhật quyền chưa hoàn tất. ${getWmsErrorMessage(error)}`
        );
      } else {
        setMessage(getWmsErrorMessage(error));
      }
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };

  return { form, setForm, message, submitting, togglePermission, submit, remove, can };
}
