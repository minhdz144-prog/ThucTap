'use client';
import { useToastError } from '@/hooks/use-toast-error';
import { useCallback, useRef, useState } from 'react';
import { showToastMessage } from '@/lib/toast-message';
import { PERMISSION, ACTION_OUTCOME } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { getWmsErrorMessage } from '@/lib/api-error';
import { userManagementService } from '../services/user-management.service';
import { userAccountSchema } from '../schemas/user-account';
import { useAuthStore } from '@/stores/auth.store';
import type { ManagedUser } from '../types/user-management.types';
import { useUserManagementAccess } from './use-user-management-access';
export function useUserAccount(id: string, onSaved: () => void, onDeleted: () => void) {
  const { can, user } = useWmsSession();
  const fetch = useCallback(() => userManagementService.getUser(id), [id]);
  const r = useScopedResource(`${user.id}:user:${id}`, can(PERMISSION.USER.READ), fetch);
  const canManage = useUserManagementAccess(r.data);
  const [busy, setBusy] = useState(false),
    [error, setError] = useToastError(undefined),
    [success, setSuccess] = useState<string>();
  const pending = useRef(false);
  async function run(
    permission: typeof PERMISSION.USER.UPDATE | typeof PERMISSION.USER.DELETE,
    send: () => Promise<unknown>,
    deleted = false,
    successMessage = 'Đã cập nhật tài khoản.'
  ) {
    if (!canManage(permission) || pending.current) return ACTION_OUTCOME.BLOCKED;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    setSuccess(undefined);
    try {
      await send();
      if (useAuthStore.getState().user?.id !== user.id) return ACTION_OUTCOME.SAVED;
      setSuccess(successMessage);
      showToastMessage('success', successMessage);
      onSaved();
      if (deleted) onDeleted();
      else await r.reload();
      return ACTION_OUTCOME.SAVED;
    } catch (e) {
      setError(getWmsErrorMessage(e));
      return ACTION_OUTCOME.REJECTED;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function save(form: { name: string; email: string; phone: string; password: string }) {
    try {
      const body = userAccountSchema.parse(form);
      return await run(PERMISSION.USER.UPDATE, () =>
        userManagementService.updateUser(id, { ...body, password: body.password || undefined })
      );
    } catch (e) {
      setError(getWmsErrorMessage(e));
      return ACTION_OUTCOME.REJECTED;
    }
  }
  return {
    r,
    busy,
    error,
    success,
    save,
    run,
    canManage,
    lock: () =>
      run(
        PERMISSION.USER.UPDATE,
        () => userManagementService.lockUser(id),
        false,
        'Đã khóa tài khoản.'
      ),
    unlock: () =>
      run(
        PERMISSION.USER.UPDATE,
        () => userManagementService.unlockUser(id),
        false,
        'Đã mở khóa tài khoản.'
      ),
    remove: () =>
      run(
        PERMISSION.USER.DELETE,
        () => userManagementService.deleteUser(id),
        true,
        'Đã xóa tài khoản.'
      ),
  };
}
export function accountForm(user: ManagedUser) {
  return { name: user.fullName, email: user.email, phone: user.phone ?? '', password: '' };
}
