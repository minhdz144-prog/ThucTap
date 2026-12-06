'use client';
import { usePickingTaskList } from '../hooks/use-picking-task-list';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { RecordCode } from '@/components/common/record-code';
import { StatusBadge } from '@/components/common/status-badge';
import { WarehouseBadge } from '@/components/common/warehouse-badge';
import { EmptyState } from '@/components/common/empty-state';
import { Card } from '@/components/ui/card';
import { PICK_TASK_STATUS } from '@/constants';
import { DataTable } from '@/components/ui/data-table';
import { Button, IconButton } from '@/components/ui/button';
import { Eye } from 'lucide-react';
import { FilterBar } from '@/components/common/filter-bar';
import type { PickTask } from '../types/outbound.types';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { pickingDocumentCode } from '../utils/outbound.utils';
export function PickingTaskList({
  warehouseId,
  revision,
  onOpenOrder,
}: {
  warehouseId?: number;
  revision: number;
  onOpenOrder: (order: { id: number; warehouseId: number }) => void;
}) {
  const {
    search,
    setSearch,
    status,
    setStatus,
    page,
    setPage,
    pageSize,
    setPageSize,
    selected,
    setSelected,
    r,
    detail,
    clearFilters,
    warehouseName,
    selectTask,
  } = usePickingTaskList({ warehouseId, revision });

  const viewTask = (task: PickTask) => (
    <IconButton
      aria-label={`Xem tiến độ ${pickingDocumentCode(task)}`}
      title="Xem tiến độ"
      disabled={!task.order}
      onClick={() => selectTask(task)}
    >
      <Eye aria-hidden="true" className="size-4" />
    </IconButton>
  );
  return (
    <section className="space-y-3">
      <FilterBar
        query={search}
        placeholder="Tìm mã lệnh soạn hoặc mã phiếu cất liên quan…"
        searchLabel="Tìm mã lệnh soạn hoặc mã phiếu cất liên quan"
        resultCount={r.data?.pagination.total ?? 0}
        onQueryChange={(value) => {
          setSearch(value.slice(0, 100));
          setPage(1);
        }}
        onClear={clearFilters}
        selects={[
          {
            label: 'Trạng thái picking',
            value: status,
            onChange: (value) => {
              setStatus(value);
              setPage(1);
            },
            options: [
              { value: '', label: 'Tất cả trạng thái picking' },
              ...Object.values(PICK_TASK_STATUS).map((value) => ({ value, label: value })),
            ],
          },
        ]}
      />
      <WorkflowFeedback
        error={r.error || detail.error}
        loading={r.loading || detail.loading}
        onRetry={() => {
          void r.reload();
          if (selected) void detail.reload();
        }}
      />
      {!r.error && (
        <DataTable
          title="Danh sách lệnh soạn hàng"
          onRefresh={() => void r.reload()}
          items={r.data?.items ?? []}
          getKey={(i) => i.id}
          loading={r.loading}
          empty={
            <EmptyState
              title={
                search.trim() || status
                  ? 'Không tìm thấy lệnh soạn phù hợp'
                  : 'Chưa có lệnh soạn hàng'
              }
              description={
                search.trim() || status
                  ? 'Không có lệnh soạn nào phù hợp với bộ lọc hiện tại.'
                  : 'Lệnh soạn sẽ xuất hiện sau khi tạo từ đơn xuất.'
              }
              action={
                search.trim() || status ? (
                  <Button variant="outline" onClick={clearFilters}>
                    Xóa bộ lọc
                  </Button>
                ) : undefined
              }
            />
          }
          pagination={{
            page,
            pageSize,
            total: r.data?.pagination.total ?? 0,
            onPageChange: setPage,
            onPageSizeChange: (n) => {
              setPageSize(n);
              setPage(1);
            },
          }}
          columns={[
            { id: 'code', header: 'Mã phiếu soạn hàng', render: pickingDocumentCode },
            { id: 'order', header: 'Đơn xuất', render: (i) => i.order?.orderNo ?? '—' },
            ...(!warehouseId
              ? [{ id: 'warehouse', header: 'Kho xuất', render: warehouseName }]
              : []),
            { id: 'status', header: 'Trạng thái', render: (i) => i.status },
            {
              id: 'assigned',
              header: 'Người phụ trách',
              render: (i) => (i.assignedTo ? `#${i.assignedTo}` : 'Chưa gán'),
            },
            {
              id: 'open',
              header: 'Thao tác',
              render: viewTask,
              truncate: false,
            },
          ]}
          renderMobile={(i) => (
            <RecordSummary
              title={<RecordCode value={pickingDocumentCode(i)} />}
              badges={!warehouseId && <WarehouseBadge name={warehouseName(i)} />}
              status={<StatusBadge status={i.status} />}
              actions={viewTask(i)}
            >
              <RecordSummaryBody fields={[{ label: 'Đơn xuất', value: i.order?.orderNo ?? '—' }]} />
            </RecordSummary>
          )}
        />
      )}
      {detail.data && (
        <Card className="space-y-2 bg-muted p-3">
          <p>
            {detail.data.orderNo} · Soạn {detail.data.progress.pickedQuantity}/
            {detail.data.progress.requiredQuantity} · {detail.data.progress.pickingPercent}%
          </p>
          <Button
            onClick={() =>
              onOpenOrder({ id: detail.data!.id, warehouseId: detail.data!.warehouseId })
            }
          >
            Mở đơn để xử lý
          </Button>{' '}
          <Button variant="outline" onClick={() => setSelected(null)}>
            Đóng tiến độ
          </Button>
        </Card>
      )}
    </section>
  );
}
