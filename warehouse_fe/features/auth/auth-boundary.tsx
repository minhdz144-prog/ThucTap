'use client';

import { HTTP_STATUS, ROUTES } from '@/constants';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

import { authApi } from '@/features/auth/login/services/auth.service';
import { useAuthStore } from '@/stores/auth.store';
import axios from 'axios';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';

export function AuthBoundary({ children }: { children: ReactNode }) {
  const router = useRouter();
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [checking, setChecking] = useState(true);
  const [connectionError, setConnectionError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!hasHydrated) return;

    if (!accessToken && !refreshToken) {
      clearSession();
      router.replace(ROUTES.LOGIN);
      return;
    }

    let active = true;

    authApi
      .profile()
      .then((profile) => {
        if (!active) return;
        setUser(profile);
        setChecking(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (axios.isAxiosError(error) && error.response?.status === HTTP_STATUS.UNAUTHORIZED) {
          clearSession();
          router.replace(ROUTES.LOGIN);
          return;
        }
        setConnectionError(true);
        setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, attempt, clearSession, hasHydrated, refreshToken, router, setUser]);

  if (connectionError) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#F7F9F8] px-4 text-[#1F2923]">
        <Card as="section" shadow="default" className="w-full max-w-md p-6 text-center">
          <h1 className="text-lg font-bold">Không thể xác minh phiên đăng nhập</h1>
          <p className="mt-2 text-sm leading-6 text-[#77827B]">
            Vui lòng kiểm tra kết nối tới máy chủ rồi thử lại.
          </p>
          <Button
            variant="primary"
            type="button"
            onClick={() => {
              setChecking(true);
              setConnectionError(false);
              setAttempt((current) => current + 1);
            }}
            className="mt-5"
          >
            <RefreshCw className="size-4" /> Thử lại
          </Button>
        </Card>
      </main>
    );
  }

  if (!hasHydrated || checking || !user) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#F7F9F8] text-[#21744F]">
        <div className="flex items-center gap-2 text-sm font-medium">
          <LoaderCircle className="size-5 animate-spin" /> Đang xác minh phiên đăng nhập…
        </div>
      </main>
    );
  }

  return children;
}
