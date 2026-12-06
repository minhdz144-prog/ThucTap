'use client';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/common/empty-state';
import { RefreshButton } from '@/components/ui/refresh-button';
import { Pagination } from '@/components/ui/pagination';
import { cn } from '@/lib/utils';
import { useState, type Key, type ReactNode } from 'react';
import { Button } from './button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './dialog';
import { visibleTableColumns } from '@/lib/table-columns';
import { useTranslation } from 'react-i18next';

export interface DataTableColumn<T> {
  id: string;
  header: string;
  render: (item: T) => ReactNode;
  renderDetail?: (item: T) => ReactNode;
  className?: string;
  headerClassName?: string;
  /** Relative share of the available width; content never determines table width. */
  weight?: number;
  truncate?: boolean;
  detailOnly?: boolean;
  priority?: number;
}

interface DataTableProps<T> {
  /** The row already opens its complete feature detail (avoid a second detail button). */
  detailsProvided?: boolean;
  /** Four-column tables can remain tabular in a narrow detail panel. */
  compact?: boolean;
  items: T[];
  columns: DataTableColumn<T>[];
  getKey: (item: T) => Key;
  renderMobile: (item: T) => ReactNode;
  header?: ReactNode;
  title?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  refreshDisabled?: boolean;
  loading?: boolean;
  loadingText?: string;
  emptyText?: string;
  empty?: ReactNode;
  pagination?: {
    total: number;
    page: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
  };
}

export function DataTable<T>({
  items,
  columns,
  getKey,
  renderMobile,
  header,
  title,
  onRefresh,
  refreshing = false,
  refreshDisabled = false,
  loading = false,
  loadingText = 'Đang tải dữ liệu…',
  emptyText = 'Không có dữ liệu phù hợp.',
  empty,
  pagination,
  compact = false,
  detailsProvided = false,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [selectedKey, setSelectedKey] = useState<Key | null>(null);
  const selected = items.find((item) => getKey(item) === selectedKey);
  const primaryColumns = visibleTableColumns(columns);
  const hasLongText = items.some((item) =>
    columns.some((column) => {
      const value = column.render(item);
      return typeof value === 'string' && value.length > 64;
    })
  );
  const hasDetails = !detailsProvided && (primaryColumns.length < columns.length || hasLongText);
  const detailsButton = (item: T) => (
    <Button
      type="button"
      variant="link"
      className="h-auto px-0 py-1 text-xs"
      aria-label={`Xem chi tiết dòng ${items.indexOf(item) + 1}`}
      onClick={() => setSelectedKey(getKey(item))}
    >
      {t('Xem chi tiết')}
    </Button>
  );
  const displayColumns: DataTableColumn<T>[] = hasDetails
    ? [
        ...primaryColumns,
        { id: 'row-details', header: 'Chi tiết', weight: 0.9, render: detailsButton },
      ]
    : primaryColumns;
  const totalWeight = displayColumns.reduce((sum, column) => sum + (column.weight ?? 1), 0);
  const rowOffset = pagination ? (pagination.page - 1) * pagination.pageSize : 0;
  const rowNumber = (index: number) => `#${String(rowOffset + index + 1).padStart(2, '0')}`;
  const state = loading ? (
    <p role="status" className="p-4 text-center text-sm text-[#77827B]">
      {t(loadingText)}
    </p>
  ) : (
    (empty ?? <EmptyState title={emptyText} />)
  );
  return (
    <TableShell>
      {header ??
        (title && (
          <TableHeader
            title={title}
            onRefresh={onRefresh}
            refreshing={refreshing || loading}
            refreshDisabled={refreshDisabled}
          />
        ))}
      <div
        role="region"
        aria-label={t(title ?? 'Danh sách dữ liệu')}
        tabIndex={0}
        className={cn(
          'wms-table-viewport hidden min-w-0 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-primary',
          compact ? '@min-[32rem]:block' : '@min-[52rem]:block'
        )}
      >
        <table
          aria-label={title}
          aria-busy={loading}
          className="wms-data-table w-full table-fixed border-collapse text-left"
        >
          <colgroup>
            <col style={{ width: compact ? '3.5rem' : '5%' }} />
            {displayColumns.map((column) => (
              <col
                key={column.id}
                style={{
                  width: compact
                    ? `calc((100% - 3.5rem) * ${(column.weight ?? 1) / totalWeight})`
                    : `${(95 * (column.weight ?? 1)) / totalWeight}%`,
                }}
              />
            ))}
          </colgroup>
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-[#E1E6E3] bg-[#FAFBFA]">
              <th
                scope="col"
                className="px-2 py-2 text-center text-[11px] font-semibold text-[#78837C]"
              >
                {t('STT')}
              </th>
              {displayColumns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className={cn(
                    'px-2 py-2 text-left text-[11px] font-semibold leading-4 text-[#78837C]',
                    column.headerClassName
                  )}
                >
                  {t(column.header)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7EBE8]">
            {loading || items.length === 0 ? (
              <tr>
                <td colSpan={displayColumns.length + 1}>{state}</td>
              </tr>
            ) : (
              items.map((item, index) => (
                <tr key={getKey(item)} className="hover:bg-[#FAFBFA]">
                  <td className="px-2 py-2 text-center align-top font-mono text-xs text-[#77827B]">
                    {rowNumber(index)}
                  </td>
                  {displayColumns.map((column) => {
                    const content = column.render(item);
                    const title =
                      typeof content === 'string' || typeof content === 'number'
                        ? String(content)
                        : undefined;
                    return (
                      <td
                        key={column.id}
                        className={cn(
                          'min-w-0 px-2 py-2 align-top text-xs leading-5 text-[#425047]',
                          column.className
                        )}
                      >
                        <div
                          title={title}
                          className={cn('wms-table-cell', title && 'line-clamp-2')}
                        >
                          {content}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div
        role="region"
        aria-label={t(title ?? 'Danh sách dữ liệu')}
        tabIndex={0}
        className={cn(
          'wms-table-viewport grid min-w-0 overflow-y-auto overscroll-contain divide-y divide-[#E7EBE8] focus-visible:outline-2 focus-visible:outline-primary',
          compact
            ? '@min-[32rem]:hidden'
            : '@min-[38rem]:grid-cols-2 @min-[38rem]:divide-y-0 @min-[52rem]:hidden'
        )}
      >
        {loading || items.length === 0 ? (
          <div className="col-span-full">{state}</div>
        ) : (
          items.map((item, index) => (
            <article
              key={getKey(item)}
              className="min-w-0 break-words p-3 @min-[38rem]:border-b @min-[38rem]:border-[#E7EBE8] @min-[38rem]:odd:border-r"
            >
              <span className="mb-1 block font-mono text-[11px] text-[#879189]">
                {rowNumber(index)}
              </span>
              <div className="min-w-0 [overflow-wrap:anywhere]">{renderMobile(item)}</div>
              {hasDetails && detailsButton(item)}
            </article>
          ))
        )}
      </div>
      {!loading && items.length > 0 && pagination && <Pagination {...pagination} />}
      <Dialog
        open={selected !== undefined && !loading}
        onOpenChange={(open) => {
          if (!open) setSelectedKey(null);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('Chi tiết dòng dữ liệu')}</DialogTitle>
            <DialogDescription>{t('Thông tin đầy đủ của dòng đã chọn.')}</DialogDescription>
          </DialogHeader>
          {selected && (
            <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
              {columns.map((column) => (
                <div key={column.id} className="min-w-0 border-b pb-2 [overflow-wrap:anywhere]">
                  <dt className="mb-1 text-xs text-muted-foreground">{t(column.header)}</dt>
                  <dd className="min-w-0">{(column.renderDetail ?? column.render)(selected)}</dd>
                </div>
              ))}
            </dl>
          )}
        </DialogContent>
      </Dialog>
    </TableShell>
  );
}

export function TableHeader({
  title,
  onRefresh,
  refreshing,
  refreshDisabled,
}: {
  title: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  refreshDisabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[#E7EBE8] px-3 py-2">
      <h2 className="text-sm font-semibold text-[#26332B]">{t(title)}</h2>
      {onRefresh && (
        <RefreshButton
          aria-label={t(`Tải lại ${title.toLocaleLowerCase('vi-VN')}`)}
          onClick={onRefresh}
          loading={refreshing}
          disabled={refreshDisabled}
        />
      )}
    </div>
  );
}

export function TableShell({ children }: { children: ReactNode }) {
  return (
    <Card shadow="subtle" className="@container min-w-0 overflow-hidden">
      {children}
    </Card>
  );
}
