'use client';

import { Button } from './button';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export function TabBar<T extends string>({
  items,
  value,
  onValueChange,
  idPrefix,
  label,
  className,
  disabled = false,
}: {
  items: Array<{ value: T; label: ReactNode }>;
  value?: T;
  onValueChange: (value: T) => void;
  idPrefix: string;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('mb-3 flex flex-wrap gap-1 border-b border-[#DDE3DF]', className)}
    >
      {items.map((item, index) => (
        <Button
          key={item.value}
          variant="plain"
          disabled={disabled}
          role="tab"
          id={`${idPrefix}-tab-${item.value}`}
          aria-controls={`${idPrefix}-panel-${item.value}`}
          aria-selected={value === item.value}
          tabIndex={value === item.value ? 0 : -1}
          className={cn(
            'min-w-0 border-b-2 px-3 py-2 text-sm font-semibold transition-colors',
            value === item.value
              ? 'border-[#21744F] text-[#21744F]'
              : 'border-transparent text-[#647068] hover:text-[#21744F]'
          )}
          onClick={() => onValueChange(item.value)}
          onKeyDown={(event) => {
            const next =
              event.key === 'ArrowRight'
                ? (index + 1) % items.length
                : event.key === 'ArrowLeft'
                  ? (index + items.length - 1) % items.length
                  : event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? items.length - 1
                      : null;
            if (next === null) return;
            event.preventDefault();
            onValueChange(items[next].value);
            document.getElementById(`${idPrefix}-tab-${items[next].value}`)?.focus();
          }}
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}
