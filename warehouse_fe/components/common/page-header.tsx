'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { ROUTES } from '@/constants';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="mb-3">
      <nav aria-label="Đường dẫn trang" className="mb-1.5 text-xs font-medium text-[#879189]">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link
              href={ROUTES.DASHBOARD}
              className="rounded hover:text-[#21744F] focus-visible:outline-2"
            >
              WMS
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3" />
          </li>
          <li aria-current={title === eyebrow ? 'page' : undefined}>{t(eyebrow)}</li>
          {title !== eyebrow && (
            <>
              <li aria-hidden="true">
                <ChevronRight className="size-3" />
              </li>
              <li aria-current="page" className="text-[#425047]">
                {t(title)}
              </li>
            </>
          )}
        </ol>
      </nav>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between [&>button]:shrink-0">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold leading-7 tracking-[-0.02em] text-[#1F2923] lg:text-2xl lg:leading-8">
            {t(title)}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-[#77827B]">{t(description)}</p>
        </div>
        {action}
      </div>
    </div>
  );
}
