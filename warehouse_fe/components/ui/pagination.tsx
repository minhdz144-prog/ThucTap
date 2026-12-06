'use client';

import { PAGE_SIZE_OPTIONS } from '@/constants';

import { IconButton } from '@/components/ui/button';
import { FilterSelect } from '@/components/ui/filter-select';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function Pagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-col gap-2 border-t border-[#E7EBE8] bg-[#FAFCFB] px-3 py-2 text-xs text-[#77827B] @min-[42rem]:flex-row @min-[42rem]:items-center @min-[42rem]:justify-between sm:px-3">
      <span>
        {t('Hiển thị')}{' '}
        <strong className="text-[#425047]">
          {start}–{end}
        </strong>{' '}
        {t('trên')} <strong className="text-[#425047]">{total}</strong> {t('kết quả')}
      </span>
      <div className="flex min-w-0 items-center justify-between gap-2 @min-[42rem]:justify-end">
        <FilterSelect
          label="Số dòng mỗi trang"
          value={String(pageSize)}
          options={PAGE_SIZE_OPTIONS.map((size) => ({
            value: String(size),
            label: `${size} / ${t('Trang').toLocaleLowerCase()}`,
          }))}
          onChange={(value) => onPageSizeChange(Number(value))}
          compact
          className="min-w-[104px] w-[104px] shrink-0 sm:w-[120px]"
        />
        <div className="flex shrink-0 items-center gap-1" role="group" aria-label={t('Phân trang')}>
          <IconButton
            tone="neutral"
            aria-label={t('Trang trước')}
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            className="size-11 rounded-lg border border-[#DDE3DF] sm:size-8"
          >
            <ChevronLeft className="size-4" />
          </IconButton>
          <span className="whitespace-nowrap px-1 tabular-nums">
            {t('Trang')} <strong>{page}</strong> / <strong>{pages}</strong>
          </span>
          <IconButton
            tone="neutral"
            aria-label={t('Trang sau')}
            onClick={() => onPageChange(page + 1)}
            disabled={page >= pages}
            className="size-11 rounded-lg border border-[#DDE3DF] sm:size-8"
          >
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
