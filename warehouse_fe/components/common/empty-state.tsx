'use client';

import { Filter, Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export function EmptyState({
  query,
  title,
  description,
  action,
}: {
  query?: string;
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  const Icon = query !== undefined ? Filter : Inbox;
  const message =
    description ??
    (query !== undefined ? t('Không có kết quả phù hợp với “{{query}}”.', { query }) : undefined);
  return (
    <div role="status" className="grid min-h-40 place-items-center px-4 py-6 text-center sm:px-8">
      <div>
        <span className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-[#E7F4ED] text-[#21744F]">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <p className="text-sm font-semibold text-[#26332B]">
          {t(title ?? 'Không tìm thấy dữ liệu')}
        </p>
        {message && <p className="mt-1 text-sm text-[#77827B]">{t(message)}</p>}
        {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
      </div>
    </div>
  );
}
