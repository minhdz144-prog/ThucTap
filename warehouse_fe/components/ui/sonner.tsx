'use client';

import { useEffect } from 'react';
import { Toaster as SonnerToaster } from 'sonner';
import { useTranslation } from 'react-i18next';
import { SESSION_NOTICE_KEY, SESSION_EXPIRED_MESSAGE } from '@/constants';
import { showToastMessage } from '@/lib/toast-message';

export function Toaster() {
  const { t } = useTranslation();
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_NOTICE_KEY)) {
        window.sessionStorage.removeItem(SESSION_NOTICE_KEY);
        showToastMessage('error', SESSION_EXPIRED_MESSAGE);
      }
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
  }, []);

  return (
    <SonnerToaster
      position="bottom-right"
      richColors
      closeButton
      duration={4000}
      visibleToasts={3}
      offset={20}
      mobileOffset={{ bottom: 80, left: 16, right: 16 }}
      containerAriaLabel={t('Thông báo hệ thống')}
      toastOptions={{ closeButtonAriaLabel: t('Đóng') }}
    />
  );
}
