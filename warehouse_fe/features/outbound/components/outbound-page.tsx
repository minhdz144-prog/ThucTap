'use client';
import { useOutboundList } from '../hooks/use-outbound-list';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useOperationFilters } from '@/hooks/use-operation-filters';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { RecordCode } from '@/components/common/record-code';
import { StatusBadge } from '@/components/common/status-badge';
import { WarehouseBadge } from '@/components/common/warehouse-badge';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { ORDER_STATUS_LABELS, FILTER_LABEL, LOCALE, PERMISSION, STATUS_LABEL } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { PageHeading } from '@/components/common/page-header';
import { StatCards } from '@/components/common/stat-card';
import { FilterBar } from '@/components/common/filter-bar';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/common/empty-state';
import { TabBar } from '@/components/ui/tab-bar';
import { Button } from '@/components/ui/button';
import { Eye } from 'lucide-react';
import { formatQuantity as qty } from '../utils/outbound.utils';
import type { DataTableColumn } from '@/components/ui/data-table';
import type { OutboundOrder } from '../types/outbound.types';
import { OutboundWorkflowDialog } from './outbound-workflow-dialog';
import { OutboundDetailDialog } from './outbound-detail-dialog';
import { PickingTaskList } from './picking-task-list';
const ORDER_STATUSES = Object.keys(ORDER_STATUS_LABELS);
export function OutboundPage() {
  const { user, workingWarehouse } = useWmsSession();
  const listState = useOperationFilters(`${user.id}:${workingWarehouse.key}`, ORDER_STATUSES);
  return (
    <OutboundWarehousePage
      key={`${user.id}:${workingWarehouse.key}`}
      warehouseId={workingWarehouse.id ? Number(workingWarehouse.id) : undefined}
      listState={listState}
    />
  );
}
function OutboundWarehousePage({
  warehouseId,
  listState,
}: {
  warehouseId?: number;
  listState: ReturnType<typeof useOperationFilters>;
}) {
  const {
    can,
    workingWarehouse,
    warehouses,
    hasScope,
    canRead,
    tab,
    pickingVisited,
    selectTab,
    pickingRevision,
    query,
    setQuery,
    setPage,
    page,
    pageSize,
    status,
    setStatus,
    setPageSize,
    selected,
    setSelected,
    linkedTab,
    setStep,
    resource,
    stats,
    hasFilters,
    clearFilters,
    changed,
    onCreated,
  } = useOutboundList({ listState });

  const warehouseName = (order: OutboundOrder) =>
    order.warehouse?.name ??
    warehouses.find((warehouse) => warehouse.id === String(order.warehouseId))?.name ??
    `Kho #${order.warehouseId}`;
  const warehouseColumns: DataTableColumn<OutboundOrder>[] = warehouseId
    ? []
    : [{ id: 'warehouse', detailOnly: true, header: 'Kho xuất', render: warehouseName }];
  const open = (o: OutboundOrder) => (
    <Button
      type="button"
      variant="link"
      className="h-auto px-0 py-1 text-xs"
      aria-label={`Xem đơn ${o.orderNo}`}
      title="Xem chi tiết đơn"
      onClick={() => setSelected({ id: o.id, warehouseId: o.warehouseId })}
    >
      <Eye aria-hidden="true" className="size-3.5" /> Xem chi tiết
    </Button>
  );
  return (
    <>
      <PageHeading
        eyebrow="Xuất hàng"
        title="Đơn xuất kho"
        description={
          warehouseId
            ? `Quản lý và theo dõi các đơn xuất hàng tại ${workingWarehouse.name}.`
            : 'Quản lý và theo dõi các đơn xuất hàng trên tất cả kho.'
        }
        action={
          hasScope && can(PERMISSION.OUTBOUND.CREATE) ? (
            <OutboundWorkflowDialog onCreated={onCreated} />
          ) : undefined
        }
      />
      {!canRead ? (
        <p role="alert">Bạn chưa có quyền xem danh sách đơn xuất trong phạm vi kho hiện tại.</p>
      ) : (
        <>
          <StatCards
            items={[
              { label: 'Đơn nháp', value: stats ? String(stats.DRAFT ?? 0) : '—' },
              {
                label: 'Đơn thiếu hàng',
                value: stats ? String(stats.SHORTAGE ?? 0) : '—',
                tone: 'orange',
              },
              {
                label: STATUS_LABEL.PICKING,
                value: stats ? String(stats.PICKING ?? 0) : '—',
                tone: 'blue',
              },
              {
                label: STATUS_LABEL.SHIPPED,
                value: stats ? String(stats.SHIPPED ?? 0) : '—',
                tone: 'green',
              },
            ]}
          />
          <TabBar
            idPrefix="outbound"
            label="Danh sách xuất kho"
            value={tab}
            items={[
              { value: 'orders', label: 'Đơn xuất' },
              { value: 'picking', label: 'Lệnh soạn hàng' },
            ]}
            onValueChange={selectTab}
          />
          {pickingVisited && (
            <div
              role="tabpanel"
              id="outbound-panel-picking"
              aria-labelledby="outbound-tab-picking"
              hidden={tab !== 'picking'}
            >
              <PickingTaskList
                warehouseId={warehouseId}
                revision={pickingRevision}
                onOpenOrder={setSelected}
              />
            </div>
          )}
          <div
            role="tabpanel"
            id="outbound-panel-orders"
            aria-labelledby="outbound-tab-orders"
            hidden={tab !== 'orders'}
          >
            <FilterBar
              query={query}
              onQueryChange={(v) => {
                setQuery(v.slice(0, 100));
              }}
              placeholder="Tìm mã đơn, khách hàng…"
              onClear={clearFilters}
              resultCount={resource.data?.pagination.total ?? 0}
              selects={[
                {
                  label: 'Người soạn',
                  value: listState.filters.onlyMine ? 'mine' : '',
                  options: [
                    { value: '', label: 'Tất cả người soạn' },
                    { value: 'mine', label: 'Được giao cho tôi' },
                  ],
                  onChange: (value) =>
                    listState.update({ onlyMine: value === 'mine' ? true : undefined }),
                },
                {
                  label: 'Hạn soạn',
                  value: listState.filters.overdue ? 'overdue' : '',
                  options: [
                    { value: '', label: 'Tất cả hạn soạn' },
                    { value: 'overdue', label: 'Quá hạn soạn' },
                  ],
                  onChange: (value) =>
                    listState.update({ overdue: value === 'overdue' ? true : undefined }),
                },
                {
                  label: 'Trạng thái',
                  value: status,
                  options: [
                    { value: '', label: FILTER_LABEL.ALL_STATUSES },
                    ...Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => ({
                      value,
                      label,
                    })),
                  ],
                  onChange: (v) => {
                    setStatus(v);
                  },
                },
              ]}
            />
            {resource.error && (
              <WorkflowFeedback
                error={resource.error ? getWmsErrorMessage(resource.error) : undefined}
                onRetry={() => void resource.reload()}
              />
            )}
            {!resource.error && (
              <DataTable
                detailsProvided
                title="Danh sách đơn xuất kho"
                onRefresh={() => void resource.reload()}
                items={resource.data?.items ?? []}
                loading={resource.isPending || resource.isFetching}
                getKey={(o) => o.id}
                empty={
                  <EmptyState
                    title={hasFilters ? 'Không tìm thấy đơn phù hợp' : 'Chưa có đơn xuất hàng'}
                    description={
                      hasFilters
                        ? 'Không có đơn xuất nào phù hợp với bộ lọc hiện tại.'
                        : 'Chưa có đơn xuất nào trong phạm vi kho hiện tại.'
                    }
                    action={
                      hasFilters ? (
                        <Button variant="outline" onClick={clearFilters}>
                          Xóa bộ lọc
                        </Button>
                      ) : undefined
                    }
                  />
                }
                columns={[
                  { id: 'code', weight: 1.5, header: 'Mã đơn', render: (o) => o.orderNo },
                  {
                    id: 'customer',
                    weight: 1.8,
                    header: 'Khách hàng',
                    render: (o) => o.customerName,
                  },
                  ...warehouseColumns,
                  {
                    id: 'status',
                    header: 'Trạng thái',
                    render: (o) => ORDER_STATUS_LABELS[o.status],
                  },
                  {
                    id: 'pick',
                    detailOnly: true,
                    header: 'Đã soạn / Cần xuất',
                    render: (o) =>
                      `${qty(o.progress.pickedQuantity)} / ${qty(o.progress.requiredQuantity)}`,
                  },
                  {
                    id: 'delivery',
                    priority: 1,
                    weight: 1.3,
                    header: 'Hẹn giao',
                    render: (o) => (
                      <>
                        <p>
                          {o.deliveryDate
                            ? new Date(o.deliveryDate).toLocaleString(LOCALE.VI)
                            : '—'}
                        </p>
                        {o.pickingDueAt && (
                          <p
                            className={o.pickingOverdue ? 'text-rose-700' : 'text-muted-foreground'}
                          >
                            Soạn: {new Date(o.pickingDueAt).toLocaleString(LOCALE.VI)}
                            {o.pickingOverdue ? ' · Quá hạn' : ''}
                          </p>
                        )}
                      </>
                    ),
                  },
                  { id: 'action', header: 'Thao tác', render: open, truncate: false },
                ]}
                renderMobile={(o) => (
                  <RecordSummary
                    title={<RecordCode value={o.orderNo} />}
                    subtitle={o.customerName}
                    badges={!warehouseId && <WarehouseBadge name={warehouseName(o)} />}
                    status={<StatusBadge status={ORDER_STATUS_LABELS[o.status]} />}
                    actions={open(o)}
                  >
                    <RecordSummaryBody
                      fields={[
                        {
                          label: 'Hẹn giao',
                          value: o.deliveryDate
                            ? new Date(o.deliveryDate).toLocaleString(LOCALE.VI)
                            : 'Chưa hẹn giao',
                        },
                        {
                          label: 'Đã soạn / Cần xuất',
                          value: (
                            <span className="font-semibold tabular-nums text-[#21744F]">
                              {qty(o.progress.pickedQuantity)} / {qty(o.progress.requiredQuantity)}
                            </span>
                          ),
                        },
                      ]}
                    />
                  </RecordSummary>
                )}
                pagination={{
                  total: resource.data?.pagination.total ?? 0,
                  page,
                  pageSize,
                  onPageChange: setPage,
                  onPageSizeChange: (n) => {
                    setPageSize(n);
                  },
                }}
              />
            )}
          </div>
        </>
      )}
      {selected !== null && (
        <OutboundDetailDialog
          key={`${selected.warehouseId}:${selected.id}`}
          id={selected.id}
          warehouseId={selected.warehouseId}
          linkedTab={linkedTab}
          onTabChange={setStep}
          onClose={() => setSelected(null)}
          onChanged={changed}
        />
      )}
    </>
  );
}
