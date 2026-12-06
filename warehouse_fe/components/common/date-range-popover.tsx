'use client';

import { DateRangeFilter } from '@/components/common/date-range-filter';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { Popover } from 'radix-ui';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

const displayDate = (value: string) => value.split('-').reverse().join('/');

export function DateRangePopover(props: Omit<ComponentProps<typeof DateRangeFilter>, 'compact'>) {
  const { t } = useTranslation();
  const { label, from, to, onFromChange, onToChange } = props;
  const active = Boolean(from || to);
  const summary =
    from && to
      ? `${displayDate(from)} – ${displayDate(to)}`
      : from
        ? `${t('Từ ngày')} ${displayDate(from)}`
        : to
          ? `${t('Đến ngày')} ${displayDate(to)}`
          : t(label);
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button
          variant="outline"
          aria-label={`${t(label)}${active ? `: ${summary}` : ''}`}
          title={summary}
          className={cn(
            'w-full min-w-0 justify-between px-3 font-normal text-[#425047]',
            active && 'border-[#21744F] bg-[#E7F4ED] text-[#21744F]'
          )}
        >
          <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-[#879189]" />
          <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className="z-[60] w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-[#DDE3DF] bg-white p-3 shadow-lg"
        >
          <DateRangeFilter {...props} />
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E1E6E3] pt-3">
            <Button
              variant="ghost"
              disabled={!active}
              onClick={() => {
                onFromChange('');
                onToChange('');
              }}
            >
              Xóa ngày
            </Button>
            <Popover.Close asChild>
              <Button>Xong</Button>
            </Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
