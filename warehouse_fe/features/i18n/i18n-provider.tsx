'use client';

import { LANGUAGE, STORAGE_KEYS } from '@/constants';

import type { AppLanguage } from '@/lib/i18n';
import { i18n } from '@/lib/i18n';
import { type ReactNode, useEffect } from 'react';
import { I18nextProvider } from 'react-i18next';

function isLanguage(value: string | null): value is AppLanguage {
  return value === LANGUAGE.VI || value === LANGUAGE.EN;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    const language: AppLanguage = isLanguage(stored) ? stored : LANGUAGE.VI;
    document.documentElement.lang = language;
    void i18n.changeLanguage(language);
  }, []);

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
