'use client';

import { ROUTES } from '@/constants';

import { authApi } from '@/features/auth/login/services/auth.service';
import { useAuthStore } from '@/stores/auth.store';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';

export function useLogout() {
  const router = useRouter();
  const clearSession = useAuthStore((state) => state.clearSession);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await authApi.logout();
    } finally {
      clearSession();
      router.replace(ROUTES.LOGIN);
      router.refresh();
    }
  }, [clearSession, loggingOut, router]);

  return { handleLogout, loggingOut };
}
