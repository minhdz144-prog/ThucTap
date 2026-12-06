'use client';
import { useStockAdjustmentList } from '../hooks/use-stock-adjustment-list';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { CheckCircle, XCircle } from 'lucide-react';
import { ADJUSTMENT_STATUS, PERMISSION } from '@/constants';
import { DataTable } from '@/components/ui/data-table';
import { IconButton } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/status-badge';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import type { StockAdjustment } from '../types/stock-adjustment.types';
export function StockAdjustmentList({ warehouseId }: { warehouseId?: number }) {
  const { user, can, r, actions, review } = useStockAdjustmentList({ warehouseId });

  const actionButtons = (item: StockAdjustment) =>
    item.status === ADJUSTMENT_STATUS.PENDING &&
    String(item.createdBy) !== String(user.id) &&
    can(PERMISSION.STOCK.APPROVE) ? (
      <div className="flex gap-2">
        <IconButton
          aria-label={`Duyệt yêu cầu #${item.id}`}
          title="Duyệt điều chỉnh"
          disabled={actions.busy}
          onClick={() => void review(item, 'approve')}
        >
          <CheckCircle className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          tone="danger"
          aria-label={`Từ chối yêu cầu #${item.id}`}
          title="Từ chối điều chỉnh"
          disabled={actions.busy}
          onClick={() => void review(item, 'reject')}
        >
          <XCircle className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
    ) : null;
  if (!can(PERMISSION.STOCK.READ)) return null;
  return (
    <section className="mt-6 space-y-3">
      <WorkflowFeedback error={r.error} onRetry={() => void r.reload()} />
      {!warehouseId && <p>Chọn một kho tại header để xem yêu cầu điều chỉnh.</p>}
      <DataTable
        title="Yêu cầu điều chỉnh tồn"
        items={r.data ?? []}
        loading={r.loading}
        getKey={(i) => i.id}
        onRefresh={() => void r.reload()}
        columns={[
          {
            id: 'inventory',
            header: 'Dòng tồn',
            truncate: false,
            render: (i) => (
              <>
                <strong>
                  {i.inventory.sku?.skuCode} · {i.inventory.sku?.name}
                </strong>
                <p className="text-xs">
                  {i.inventory.location?.fullPath || i.inventory.location?.code} ·{' '}
                  {i.inventory.lot?.lotNo ?? 'Không lô'}
                </p>
              </>
            ),
          },
          {
            id: 'quantity',
            header: 'Hệ thống / Thực đếm',
            render: (i) => `${i.systemQuantity} / ${i.countedQuantity}`,
          },
          { id: 'reason', header: 'Lý do', truncate: false, render: (i) => i.reason },
          { id: 'creator', header: 'Người lập', render: (i) => i.creator.fullName || 'Người dùng' },
          {
            id: 'status',
            header: 'Trạng thái',
            render: (i) => (
              <StatusBadge
                status={
                  i.status === ADJUSTMENT_STATUS.PENDING
                    ? 'Chờ quản lý ký duyệt'
                    : i.status === ADJUSTMENT_STATUS.APPROVED
                      ? 'Đã duyệt'
                      : 'Đã từ chối'
                }
              />
            ),
          },
          { id: 'actions', header: 'Thao tác', truncate: false, render: actionButtons },
        ]}
        renderMobile={(i) => (
          <RecordSummary
            title={i.inventory.sku?.name}
            subtitle={i.inventory.sku?.skuCode}
            status={
              <StatusBadge
                status={
                  i.status === ADJUSTMENT_STATUS.PENDING
                    ? 'Chờ quản lý ký duyệt'
                    : i.status === ADJUSTMENT_STATUS.APPROVED
                      ? 'Đã duyệt'
                      : 'Đã từ chối'
                }
              />
            }
            actions={actionButtons(i)}
          >
            <RecordSummaryBody
              fields={[
                {
                  label: 'Vị trí',
                  value: i.inventory.location?.fullPath || i.inventory.location?.code,
                },
                {
                  label: 'Hệ thống / Thực đếm',
                  value: `${i.systemQuantity} / ${i.countedQuantity}`,
                },
                { label: 'Lý do', value: i.reason },
                { label: 'Người lập', value: i.creator.fullName || 'Người dùng' },
              ]}
            />
          </RecordSummary>
        )}
      />
    </section>
  );
}
