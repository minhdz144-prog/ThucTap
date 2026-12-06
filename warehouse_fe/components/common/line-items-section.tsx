'use client';

import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { IconButton } from '@/components/ui/button';

/** Keep the add action above the SKU rows in every document form. */
export function LineItemsSection({
  title = 'Dòng hàng',
  count,
  onAdd,
  disabled = false,
  children,
}: {
  title?: string;
  count: number;
  onAdd: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const headingId = useId();
  const { t } = useTranslation();
  return (
    <section className="space-y-3 border-t border-[#E1E6E3] pt-4" aria-labelledby={headingId}>
      <div className="flex items-center justify-between gap-3">
        <h3 id={headingId} className="text-sm font-semibold text-[#26332B]">
          {t(title)} <span className="ml-1 text-[#77827B]">({count})</span>
        </h3>
        <IconButton
          tone="success"
          aria-label={t('Thêm dòng')}
          title={t('Thêm dòng')}
          disabled={disabled}
          onClick={onAdd}
        >
          <Plus aria-hidden="true" className="size-4" />
        </IconButton>
      </div>
      {children}
    </section>
  );
}
