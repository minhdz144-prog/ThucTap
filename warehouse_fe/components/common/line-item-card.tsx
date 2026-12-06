'use client';

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function LineItemCard({
  number,
  onRemove,
  removeDisabled = false,
  children,
}: {
  number: number;
  onRemove: () => void;
  removeDisabled?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const removeLabel = `${t('Xóa dòng')} ${number}`;

  return (
    <Card
      as="article"
      surface="muted"
      aria-label={`${t('Dòng hàng')} ${number}`}
      className="min-w-0 p-3 sm:p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-[#425047]">
          {t('Dòng')} {number}
        </h4>
        <IconButton
          tone="danger"
          type="button"
          aria-label={removeLabel}
          title={removeLabel}
          disabled={removeDisabled}
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </IconButton>
      </div>
      {children}
    </Card>
  );
}
