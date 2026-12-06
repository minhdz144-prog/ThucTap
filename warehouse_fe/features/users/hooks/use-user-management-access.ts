'use client';

import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useAuthStore } from '@/stores/auth.store';
import { useCallback } from 'react';
import type { ManagedUser } from '../types/user-management.types';
import { canAssignUserRole, canManageUserAccount } from '../utils/user-account-access';

export function useRoleGrantAccess(
  permission: typeof PERMISSION.USER.CREATE | typeof PERMISSION.USER.UPDATE
) {
  const { can } = useWmsSession();
  const actor = useAuthStore((state) => state.user);
  const warehouseKey = useAuthStore((state) => state.workingWarehouseKey);
  return useCallback(
    (role: string, warehouseId: string) => {
      const current = useAuthStore.getState();
      return (
        current.user === actor &&
        current.workingWarehouseKey === warehouseKey &&
        can(permission) &&
        canAssignUserRole(actor, role, warehouseId || null)
      );
    },
    [actor, can, permission, warehouseKey]
  );
}

export function useUserManagementAccess(target?: ManagedUser | null) {
  const { can } = useWmsSession();
  const actor = useAuthStore((state) => state.user);
  const warehouseKey = useAuthStore((state) => state.workingWarehouseKey);

  return (
    permission: typeof PERMISSION.USER.UPDATE | typeof PERMISSION.USER.DELETE,
    account = target
  ) => {
    const current = useAuthStore.getState();
    return (
      current.user === actor &&
      current.workingWarehouseKey === warehouseKey &&
      can(permission) &&
      canManageUserAccount(actor, account)
    );
  };
}
