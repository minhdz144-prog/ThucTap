'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { DEFAULT_PAGINATION } from '@/constants';

import { EmptyState } from '@/components/common/empty-state';
import { PageHeading } from '@/components/common/page-header';
import { DataTable } from '@/components/ui/data-table';
import { FilterBar } from '@/components/common/filter-bar';
import type { StatCardItem } from '@/components/common/stat-card';
import { StatCards } from '@/components/common/stat-card';
import { StatusBadge } from '@/components/common/status-badge';
import { RecordSummary } from '@/components/common/record-summary';
import { useRecordsPage } from '@/hooks/use-records-page';
import type { ReactNode } from 'react';

export interface RecordsColumn<T> {
  label: string;
  key: keyof T;
  render?: (row: T) => ReactNode;
  renderDetail?: (row: T) => ReactNode;
  className?: string;
  weight?: number;
  truncate?: boolean;
  detailOnly?: boolean;
  priority?: number;
}

interface RecordsPageProps<T extends object> {
  detailsProvided?: boolean;
  serverState?: {
    additionalActiveCount?: number;
    toolbar?: ReactNode;
    query: string;
    onQueryChange: (value: string) => void;
    onClear: () => void;
    selects: NonNullable<Parameters<typeof FilterBar>[0]['selects']>;
    page: number;
    pageSize: number;
    onPageChange: (value: number) => void;
    onPageSizeChange: (value: number) => void;
  };
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
  stats: StatCardItem[];
  rows: T[];
  rowKey: keyof T;
  total: number;
  columns: Array<RecordsColumn<T>>;
  searchPlaceholder: string;
  filterSets?: Array<{ label: string; options: string[]; key?: keyof T }>;
  inlineFilters?: boolean;
  searchKeys: Array<keyof T>;
  statusKey?: keyof T;
  mobileTitle: (row: T) => ReactNode;
  mobileSubtitle: (row: T) => ReactNode;
  mobileMeta: (row: T) => ReactNode;
  mobileAction?: (row: T) => ReactNode;
  loading?: boolean;
  error?: string | null;
}

export function RecordsPage<T extends object>({
  eyebrow,
  title,
  description,
  action,
  stats,
  rows,
  rowKey,
  total,
  columns,
  searchPlaceholder,
  filterSets = [],
  inlineFilters = false,
  searchKeys,
  statusKey,
  mobileTitle,
  mobileSubtitle,
  mobileMeta,
  mobileAction,
  loading = false,
  error,
  serverState,
  detailsProvided,
}: RecordsPageProps<T>) {
  const { query, setQuery, page, setPage, pageSize, setPageSize, filtered, paginated, selects } =
    useRecordsPage({ rows, filterSets, searchKeys });
  return (
    <>
      <PageHeading eyebrow={eyebrow} title={title} description={description} action={action} />
      {stats.length > 0 && <StatCards items={stats} />}
      {error && <WorkflowFeedback error={error} />}
      <FilterBar
        additionalActiveCount={serverState?.additionalActiveCount}
        toolbar={serverState?.toolbar}
        inlineFilters={inlineFilters}
        query={serverState?.query ?? query}
        onClear={serverState?.onClear}
        onQueryChange={
          serverState?.onQueryChange ??
          ((value) => {
            setPage(DEFAULT_PAGINATION.PAGE);
            setQuery(value);
          })
        }
        placeholder={searchPlaceholder}
        selects={serverState?.selects ?? selects}
        resultCount={serverState ? total : filtered.length}
      />
      <DataTable
        detailsProvided={detailsProvided}
        items={serverState ? rows : paginated}
        columns={columns.map((column) => ({
          id: String(column.key),
          header: column.label,
          className: column.className,
          weight: column.weight,
          truncate: column.truncate,
          detailOnly: column.detailOnly,
          priority: column.priority,
          render: (row: T) => (column.render ? column.render(row) : String(row[column.key] ?? '')),
          renderDetail: column.renderDetail,
        }))}
        getKey={(row) => String(row[rowKey] ?? '')}
        renderMobile={(row) => (
          <RecordSummary
            title={mobileSubtitle(row)}
            subtitle={<span className="font-mono">{mobileTitle(row)}</span>}
            status={statusKey && <StatusBadge status={String(row[statusKey] ?? '')} />}
            actions={mobileAction?.(row)}
          >
            {mobileMeta(row)}
          </RecordSummary>
        )}
        loading={loading}
        empty={<EmptyState query={serverState?.query ?? query} />}
        pagination={
          serverState
            ? {
                total,
                page: serverState.page,
                pageSize: serverState.pageSize,
                onPageChange: serverState.onPageChange,
                onPageSizeChange: serverState.onPageSizeChange,
              }
            : filtered.length
              ? {
                  total: filtered.length || total,
                  page,
                  pageSize,
                  onPageChange: setPage,
                  onPageSizeChange: (value) => {
                    setPageSize(value);
                    setPage(DEFAULT_PAGINATION.PAGE);
                  },
                }
              : undefined
        }
      />
    </>
  );
}
