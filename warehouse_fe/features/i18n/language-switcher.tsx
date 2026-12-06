'use client';
import { Card } from '@/components/ui/card';

import { LANGUAGE, SUPPORTED_LANGUAGES, STORAGE_KEYS } from '@/constants';

import { Button } from '@/components/ui/button';

import type { AppLanguage } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Languages } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export function LanguageSwitcher({ mobile = false }: { mobile?: boolean }) {
  const { i18n } = useTranslation();
  const language: AppLanguage = i18n.resolvedLanguage === LANGUAGE.EN ? LANGUAGE.EN : LANGUAGE.VI;

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const handleChange = (next: AppLanguage) => {
    window.localStorage.setItem(STORAGE_KEYS.LANGUAGE, next);
    void i18n.changeLanguage(next);
  };

  if (mobile) {
    return (
      <Card className="mt-5 flex items-center justify-between p-3">
        <span className="inline-flex items-center gap-2 text-sm font-medium text-[#425047]">
          <Languages className="size-4" />
          {language === LANGUAGE.VI ? 'Ngôn ngữ' : 'Language'}
        </span>
        <div className="flex rounded-md bg-[#F2F6F4] p-1">
          {SUPPORTED_LANGUAGES.map((item) => (
            <Button
              variant="plain"
              key={item}
              type="button"
              onClick={() => handleChange(item)}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-bold uppercase',
                language === item ? 'bg-white text-[#21744F] shadow-sm' : 'text-[#77827B]'
              )}
            >
              {item}
            </Button>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Button
      variant="outline"
      type="button"
      onClick={() => handleChange(language === LANGUAGE.VI ? LANGUAGE.EN : LANGUAGE.VI)}
      aria-label={language === LANGUAGE.VI ? 'Switch to English' : 'Chuyển sang tiếng Việt'}
      className="bg-white px-3 text-[#425047]"
    >
      <Languages className="size-4 text-[#21744F]" />
      {language.toUpperCase()}
    </Button>
  );
}
