'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { LOCALE, PERMISSION, TASK_STATUS, STATUS_LABEL } from '@/constants';

import { ExpiryDashboard } from '@/features/reports/components/expiry-dashboard';
import { Button } from '@/components/ui/button';
import { PageHeading } from '@/components/common/page-header';
import { Card } from '@/components/ui/card';
import { StatCards } from '@/components/common/stat-card';
import { StatusBadge } from '@/components/common/status-badge';
import { useDashboardPage } from '@/features/dashboard/hooks/use-dashboard-page';
import { cn } from '@/lib/utils';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

export function DashboardPage() {
  const {
    can,
    onlyMine,
    setOnlyMine,
    tab,
    setTab,
    pendingCount,
    tabs,
    visibleTasks,
    inventory,
    inventoryLoading,
    inventoryError,
    tasksLoading,
    tasksError,
    reloadTasks,
    warehouseName,
  } = useDashboardPage();
  return (
    <>
      <PageHeading
        eyebrow="Tổng quan vận hành"
        title="Tổng quan kho nông sản"
        description="Theo dõi nhập, xuất, tồn theo lô và công việc tại kho đang chọn."
      />
      <StatCards
        items={[
          ...(can(PERMISSION.INVENTORY.READ)
            ? [
                {
                  label: 'SKU có bản ghi tồn',
                  value: inventoryLoading
                    ? 'Đang tải…'
                    : inventoryError
                      ? '—'
                      : formatQuantity(inventory?.totalSkus ?? 0),
                  note: inventoryLoading
                    ? `Đang cập nhật theo ${warehouseName}`
                    : `${formatQuantity(inventory?.totalLots ?? 0)} lô · ${warehouseName}`,
                  tone: 'green' as const,
                },
              ]
            : []),
          {
            label: 'Công việc chờ xử lý',
            value: tasksLoading ? 'Đang tải…' : tasksError ? '—' : String(pendingCount),
            note: warehouseName,
            tone: 'blue',
          },
        ]}
      />
      {inventoryError && <WorkflowFeedback error={inventoryError} />}
      <ExpiryDashboard />
      <Card shadow="default" as="section" className="overflow-hidden">
        <div className="px-3 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#26332B]">Công việc mới nhất</h2>
            {can(PERMISSION.OUTBOUND.READ) && (
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={onlyMine}
                  onChange={(e) => setOnlyMine(e.target.checked)}
                />
                Đơn xuất được giao cho tôi
              </label>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Hiển thị tối đa 20 phiếu mỗi loại. Chỉ số chờ xử lý được tính trên toàn bộ dữ liệu.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1 sm:flex sm:flex-wrap border-b border-[#E7EBE8] pb-2">
            {tabs.map((item) => (
              <Button
                variant="plain"
                key={item.label}
                onClick={() => setTab(item.label)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm',
                  tab === item.label
                    ? 'bg-[#E7F4ED] text-[#21744F]'
                    : 'text-[#6D7971] hover:bg-[#F7F9F8]'
                )}
              >
                <span>{item.label}</span>
                <span
                  className={cn(
                    'grid min-w-5 place-items-center rounded-full px-1.5 py-0.5 text-[10px]',
                    tab === item.label ? 'bg-[#21744F] text-white' : 'bg-[#EEF1EF] text-[#647068]'
                  )}
                >
                  {item.count}
                </span>
              </Button>
            ))}
          </div>
        </div>
        <div
          role="region"
          aria-label="Công việc mới nhất"
          tabIndex={0}
          className="wms-table-viewport overflow-y-auto overscroll-contain divide-y divide-[#E7EBE8]"
        >
          <WorkflowFeedback
            error={tasksError}
            loading={tasksLoading}
            onRetry={() => void reloadTasks()}
          />
          {visibleTasks.length ? (
            visibleTasks.map((task) => (
              <Link
                key={task.key}
                href={task.route}
                className="group flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-[#FAFBFA] sm:px-3"
              >
                <span
                  className={cn(
                    'grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold',
                    task.tone
                  )}
                >
                  {task.kind}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-xs font-medium text-[#879189] [overflow-wrap:anywhere]">
                    {task.code}
                  </span>
                  <span className="mt-0.5 block break-words text-sm font-semibold text-[#26332B]">
                    {task.title}
                  </span>
                  <span className="mt-1 block break-words text-xs text-[#7C8880]">
                    {task.detail}
                  </span>
                </span>
                <StatusBadge
                  status={
                    task.status === TASK_STATUS.PENDING
                      ? STATUS_LABEL.PENDING
                      : task.status === TASK_STATUS.COMPLETED
                        ? STATUS_LABEL.COMPLETED
                        : 'Đang thực hiện'
                  }
                  tone={
                    task.status === TASK_STATUS.PENDING
                      ? 'warning'
                      : task.status === TASK_STATUS.COMPLETED
                        ? 'success'
                        : 'info'
                  }
                  className="hidden sm:inline-flex"
                />
                <ArrowRight className="size-4 shrink-0 text-[#A1AAA4] transition group-hover:translate-x-1 group-hover:text-[#21744F]" />
              </Link>
            ))
          ) : !tasksLoading && !tasksError ? (
            <div className="p-5 text-center text-sm text-[#7C8880]">
              Không có công việc trong nhóm này.
            </div>
          ) : null}
        </div>
      </Card>
    </>
  );
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat(LOCALE.VI, { maximumFractionDigits: 4 }).format(value);
}
