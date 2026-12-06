'use client';

import { TextField } from '@/components/ui/fields';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

export function DateRangeFilter({
  label,
  from,
  to,
  onFromChange,
  onToChange,
  compact = false,
}: {
  label: string;
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="min-w-0 sm:col-span-2">
      <legend className={cn('mb-1 text-xs font-medium text-[#647068]', compact && 'sr-only')}>
        {t(label)}
      </legend>
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <TextField
          label={t('Từ ngày')}
          labelClassName="min-w-0 text-xs text-[#647068]"
          className="min-w-0"
          type="date"
          max={to || undefined}
          value={from}
          onValueChange={onFromChange}
        />
        <TextField
          label={t('Đến ngày')}
          labelClassName="min-w-0 text-xs text-[#647068]"
          className="min-w-0"
          type="date"
          min={from || undefined}
          value={to}
          onValueChange={onToChange}
        />
      </div>
    </fieldset>
  );
}
