'use client';
import { useLedgerPage } from '../hooks/use-ledger-page';
import { CsvExportButton } from '@/components/common/csv-export-button';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { DEFAULT_PAGINATION, PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { PageHeading } from '@/components/common/page-header';
import { StatCards } from '@/components/common/stat-card';
import { FilterBar } from '@/components/common/filter-bar';
import { DateRangePopover } from '@/components/common/date-range-popover';
import { LedgerTable } from './ledger-table';
import { IconButton } from '@/components/ui/button';
import { X } from 'lucide-react';
import { ledgerDateRange, reportQuantity as qty } from '@/features/reports/utils/report.utils';
import type { LedgerInitialFilter } from '@/features/reports/types/report.types';
export function LedgerPage({ initial = {} }: { initial?: LedgerInitialFilter }) {
  const { user, workingWarehouse } = useWmsSession();
  return (
    <Ledger
      key={`${user.id}:${workingWarehouse.key}:${JSON.stringify(initial)}`}
      warehouseId={workingWarehouse.id ? Number(workingWarehouse.id) : undefined}
      initial={
        !workingWarehouse.id || initial.warehouseId === Number(workingWarehouse.id) ? initial : {}
      }
    />
  );
}
function Ledger({ warehouseId, initial }: { warehouseId?: number; initial: LedgerInitialFilter }) {
  const {
    can,
    workingWarehouse,
    f,
    lot,
    setLot,
    from,
    setFrom,
    to,
    setTo,
    search,
    sku,
    location,
    invalidDates,
    resource,
    summary,
    clear,
  } = useLedgerPage({ warehouseId, initial });

  return (
    <>
      <PageHeading
        action={
          can(PERMISSION.REPORT.READ) ? (
            <CsvExportButton
              endpoint="/reports/stock-ledger-history/export"
              disabled={invalidDates}
              filters={{
                warehouseId,
                search: search.trim() || undefined,
                skuId: sku || undefined,
                locationId: location || undefined,
                lotId: lot,
                ...ledgerDateRange(from, to),
              }}
            />
          ) : undefined
        }
        eyebrow="Báo cáo"
        title="Thẻ kho & sổ chi tiết hàng hóa"
        description={`${workingWarehouse.name} · Biến động nhập/xuất, tồn trước/sau theo SKU, lô và vị trí.`}
      />
      {!can(PERMISSION.REPORT.READ) ? (
        <p>Bạn chưa có quyền xem báo cáo.</p>
      ) : (
        <>
          <StatCards
            items={[
              { label: 'Tổng giao dịch', value: summary ? String(summary.totalEntries) : '—' },
              { label: 'Tổng nhập', value: qty(summary?.totalInQuantity), tone: 'green' },
              { label: 'Tổng xuất', value: qty(summary?.totalOutQuantity), tone: 'orange' },
              { label: 'Biến động ròng', value: qty(summary?.netMovement), tone: 'blue' },
            ]}
          />
          <FilterBar
            inlineFilters
            query={search}
            onQueryChange={f.update(f.setSearch)}
            placeholder="Tìm SKU, ô kệ, chứng từ, ghi chú…"
            additionalActiveCount={Number(Boolean(from || to)) + Number(Boolean(lot))}
            resultCount={resource.data?.pagination.total ?? 0}
            selects={f.selects}
            onClear={clear}
            inlineControls={
              <DateRangePopover
                label="Ngày giao dịch"
                from={from}
                to={to}
                onFromChange={f.update(setFrom)}
                onToChange={f.update(setTo)}
              />
            }
            toolbar={
              lot ? (
                <div className="inline-flex max-w-full items-center gap-2 rounded-md bg-[#E7F4ED] pl-3 text-xs text-[#21744F]">
                  <span className="min-w-0 truncate">Lô: {initial.lotNo ?? `#${lot}`}</span>
                  <IconButton
                    aria-label="Bỏ lọc lô"
                    title="Bỏ lọc lô"
                    onClick={() => {
                      setLot(undefined);
                      f.setPage(DEFAULT_PAGINATION.PAGE);
                    }}
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </IconButton>
                </div>
              ) : undefined
            }
          />
          {invalidDates && (
            <p role="alert" className="mb-3 text-sm text-red-700">
              Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.
            </p>
          )}
          {f.filterError && (
            <WorkflowFeedback
              error={f.filterError ? 'Không tải được lựa chọn lọc: ' + f.filterError : undefined}
              onRetry={f.retryOptions}
            />
          )}
          {resource.error && (
            <WorkflowFeedback error={resource.error} onRetry={() => void resource.reload()} />
          )}
          <LedgerTable
            entries={resource.data?.entries ?? []}
            loading={resource.loading}
            onRefresh={() => void resource.reload()}
            pagination={f.pagination(resource.data?.pagination.total ?? 0)}
          />
        </>
      )}
    </>
  );
}
