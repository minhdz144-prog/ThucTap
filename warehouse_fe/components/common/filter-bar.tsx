'use client';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FilterSelect } from '@/components/ui/filter-select';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface FilterDefinition {
  label: string;
  options: Array<string | { value: string; label: string; disabled?: boolean }>;
  value: string;
  onChange: (value: string) => void;
  defaultValue?: string;
}

interface FiltersProps {
  query: string;
  onQueryChange: (value: string) => void;
  placeholder: string;
  searchLabel?: string;
  onClear?: () => void;
  selects?: FilterDefinition[];
  resultCount: number;
  hideSearch?: boolean;
  children?: ReactNode;
  toolbar?: ReactNode;
  /** Compact custom criteria, such as a date-range popover, in the main row. */
  inlineControls?: ReactNode;
  compact?: boolean;
  primarySelectCount?: number;
  /** Show all criteria in one toolbar instead of an expandable panel. */
  inlineFilters?: boolean;
  /** Number of active criteria rendered by children (e.g. one date range). */
  additionalActiveCount?: number;
}

function defaultValue(select: FilterDefinition) {
  const firstOption = select.options[0];
  return (
    select.defaultValue ??
    (typeof firstOption === 'string' ? firstOption : firstOption?.value) ??
    ''
  );
}

export function FilterBar({
  query,
  onQueryChange,
  placeholder,
  searchLabel = 'Tìm kiếm',
  onClear,
  selects = [],
  resultCount,
  hideSearch = false,
  children,
  toolbar,
  inlineControls,
  compact = false,
  primarySelectCount = 1,
  inlineFilters = false,
  additionalActiveCount = 0,
}: FiltersProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const filterPanelId = useId();
  const visibleSelects = inlineFilters ? selects : selects.slice(0, primarySelectCount);
  const extraSelects = inlineFilters ? [] : selects.slice(primarySelectCount);
  const isActive = (select: FilterDefinition) => select.value !== defaultValue(select);
  const extraActiveCount = extraSelects.filter(isActive).length + additionalActiveCount;
  const activeCount =
    selects.filter(isActive).length + additionalActiveCount + Number(Boolean(query.trim()));
  const hasExtraFilters = !inlineFilters && (extraSelects.length > 0 || Boolean(children));
  const canClear = Boolean(onClear || selects.length || !hideSearch);
  const clear = () => {
    if (onClear) {
      onClear();
      return;
    }
    onQueryChange('');
    selects.forEach((select) => select.onChange(defaultValue(select)));
  };
  const renderSelect = (select: FilterDefinition) => (
    <FilterSelect
      key={select.label}
      label={select.label}
      value={select.value}
      options={select.options.map((option) =>
        typeof option === 'string' ? { value: option, label: option } : option
      )}
      onChange={select.onChange}
      className="w-full min-w-0"
    />
  );
  return (
    <Card shadow="subtle" className="mb-3 p-2">
      <div className={cn('flex flex-wrap gap-2', inlineFilters ? 'items-end' : 'items-center')}>
        {!hideSearch && (
          <label
            className={cn(
              'relative min-w-0 flex-1 sm:min-w-[180px]',
              visibleSelects.length > 0 && 'basis-full sm:basis-0'
            )}
          >
            <span className="sr-only">{t(searchLabel)}</span>
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#879189]"
            />
            <Input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={t(placeholder)}
              className="bg-white pl-9 pr-3 placeholder:text-[#9AA49E]"
            />
          </label>
        )}
        {visibleSelects.map((select) => (
          <div key={select.label} className="min-w-0 flex-1 basis-[140px] sm:max-w-[200px]">
            {renderSelect(select)}
          </div>
        ))}
        {inlineControls && (
          <div className="min-w-[176px] flex-1 basis-[176px] sm:max-w-[200px]">
            {inlineControls}
          </div>
        )}
        {inlineFilters && children && (
          <div className="min-w-0 basis-full sm:basis-[300px] sm:flex-[2]">{children}</div>
        )}
        {hasExtraFilters && (
          <Button
            variant="outline"
            type="button"
            aria-expanded={expanded}
            aria-controls={filterPanelId}
            onClick={() => setExpanded(!expanded)}
            className={cn(
              'shrink-0 px-3',
              extraActiveCount > 0 && 'border-[#21744F] bg-[#E7F4ED] text-[#21744F]'
            )}
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            {t('Lọc thêm')}
            {extraActiveCount > 0 && ` (${extraActiveCount})`}
          </Button>
        )}
        {canClear && (
          <Button
            variant="ghost"
            type="button"
            onClick={clear}
            className="shrink-0 px-2"
            aria-label={t('Xoá lọc')}
          >
            <X aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">{t('Xoá lọc')}</span>
          </Button>
        )}
        <span
          aria-live="polite"
          className={cn(
            'ml-auto shrink-0 text-xs text-[#879189]',
            inlineFilters && 'h-10 leading-10'
          )}
        >
          <strong className="font-semibold text-[#425047]">{resultCount}</strong> {t('kết quả')}
          {activeCount > 0 && (
            <>
              {' '}
              · {activeCount} {t('bộ lọc')}
            </>
          )}
        </span>
      </div>
      {toolbar && (
        <div className={cn('mt-2 min-w-0 border-t border-[#E1E6E3] pt-2', compact && 'text-sm')}>
          {toolbar}
        </div>
      )}
      {hasExtraFilters && (
        <div
          id={filterPanelId}
          hidden={!expanded}
          className={
            expanded
              ? 'mt-2 grid min-w-0 items-end gap-2 border-t border-[#E1E6E3] pt-2 sm:grid-cols-2 lg:grid-cols-3'
              : 'hidden'
          }
        >
          {extraSelects.map(renderSelect)}
          {children}
        </div>
      )}
    </Card>
  );
}
