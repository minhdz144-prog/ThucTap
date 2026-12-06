'use client';

import { useCallback, useMemo } from 'react';
import type { PermissionCode } from '@/constants';
import { useAuthStore } from '@/stores/auth.store';

// Global endpoints accept a matching permission from any assignment (ProtectGuard).
// Subscribe to the user only so header warehouse changes do not reset drafts or reads.
export function useMasterDataPermissions() {
  const user = useAuthStore((state) => state.user);
  const codes = useMemo(
    () => new Set(user?.assignments.flatMap((assignment) => assignment.permissions) ?? []),
    [user]
  );
  const can = useCallback((permission: PermissionCode) => codes.has(permission), [codes]);
  return { can, userId: user?.id ?? '' };
}
