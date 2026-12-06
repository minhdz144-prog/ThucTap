'use client';
import { useWarehouseWorkflowList } from '../hooks/use-warehouse-workflow-list';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { RecordCode } from '@/components/common/record-code';
import { WarehouseActionDialog } from '@/components/common/warehouse-action-dialog';
import { StatusBadge } from '@/components/common/status-badge';
import { WarehouseBadge } from '@/components/common/warehouse-badge';
import { WORKFLOW_KIND, MOVEMENT_STATUS_LABELS } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { PageHeading } from '@/components/common/page-header';
import { FilterBar } from '@/components/common/filter-bar';
import { DataTable } from '@/components/ui/data-table';
import { IconButton } from '@/components/ui/button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Eye, Plus } from 'lucide-react';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { StatCards } from '@/components/common/stat-card';
import type { WorkflowKind } from '../types/warehouse-workflow.types';
import { MovementDocumentEditor } from './movement-document-editor';
import { MovementDocumentDetail } from './movement-document-detail';
function WorkflowPage({ kind }: { kind: WorkflowKind }) {
  const { user, workingWarehouse } = useWmsSession();
  return (
    <WarehousePage
      key={`${user.id}:${workingWarehouse.key}:${kind}`}
      warehouseId={workingWarehouse.id ? Number(workingWarehouse.id) : undefined}
      kind={kind}
    />
  );
}
function WarehousePage({ kind, warehouseId }: { kind: WorkflowKind; warehouseId?: number }) {
  const {
    can,
    search,
    setSearch,
    status,
    setStatus,
    page,
    setPage,
    pageSize,
    setPageSize,
    creating,
    setCreating,
    selected,
    setSelected,
    permission,
    readable,
    r,
  } = useWarehouseWorkflowList({ kind, warehouseId });

  return (
    <>
      <PageHeading
        eyebrow="Vận hành kho"
        title={kind === WORKFLOW_KIND.PUTAWAY ? 'Cất hàng lên kệ' : 'Quản lý phiếu điều chuyển'}
        description="Theo dõi phiếu thực tế và xác nhận chuyển tồn giữa các vị trí trong kho."
        action={
          <PrimaryButton disabled={!can(permission)} onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" className="size-4" /> Tạo phiếu
          </PrimaryButton>
        }
      />
      {!readable ? (
        <p>Bạn chưa có quyền xem phiếu.</p>
      ) : (
        <>
          <StatCards
            items={Object.entries(MOVEMENT_STATUS_LABELS).map(([s, label]) => ({
              label,
              value: r.data ? String(r.data.stats[s] ?? 0) : '—',
            }))}
          />
          <FilterBar
            query={search}
            onQueryChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Tìm mã phiếu, SKU…"
            resultCount={r.data?.pagination.total ?? 0}
            selects={[
              {
                label: 'Trạng thái',
                value: status,
                onChange: (v) => {
                  setStatus(v);
                  setPage(1);
                },
                options: [
                  { value: '', label: 'Tất cả trạng thái' },
                  ...Object.entries(MOVEMENT_STATUS_LABELS).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ],
              },
            ]}
          />
          <WorkflowFeedback error={r.error} loading={r.loading} onRetry={() => void r.reload()} />
          <DataTable
            detailsProvided
            title={
              kind === WORKFLOW_KIND.PUTAWAY
                ? 'Danh sách phiếu cất hàng'
                : 'Danh sách phiếu điều chuyển'
            }
            onRefresh={() => void r.reload()}
            items={r.data?.items ?? []}
            getKey={(i) => i.id}
            loading={r.loading}
            pagination={{
              total: r.data?.pagination.total ?? 0,
              page,
              pageSize,
              onPageChange: setPage,
              onPageSizeChange: (n) => {
                setPageSize(n);
                setPage(1);
              },
            }}
            columns={[
              {
                id: 'warehouse',
                header: 'Kho',
                render: (i) => <WarehouseBadge warehouseId={i.warehouseId} />,
              },
              { id: 'code', header: 'Mã phiếu', render: (i) => i.taskNo },
              {
                id: 'lines',
                header: 'Mặt hàng',
                render: (i) =>
                  i.items.length + ' dòng · ' + i.items.map((l) => l.sku.skuCode).join(', '),
              },
              {
                id: 'status',
                header: 'Trạng thái',
                render: (i) => (
                  <StatusBadge status={MOVEMENT_STATUS_LABELS[i.status] ?? i.status} />
                ),
              },
              {
                id: 'date',
                header: 'Tạo lúc',
                render: (i) => new Date(i.createdAt).toLocaleString('vi-VN'),
              },
              {
                id: 'open',
                header: 'Thao tác',
                render: (i) => (
                  <IconButton
                    aria-label={`Xem phiếu ${i.taskNo}`}
                    title="Xem chi tiết"
                    onClick={() => setSelected({ id: i.id, warehouseId: i.warehouseId })}
                  >
                    <Eye aria-hidden="true" className="size-4" />
                  </IconButton>
                ),
              },
            ]}
            renderMobile={(i) => (
              <RecordSummary
                title={<RecordCode value={i.taskNo} />}
                badges={<WarehouseBadge warehouseId={i.warehouseId} />}
                status={<StatusBadge status={MOVEMENT_STATUS_LABELS[i.status] ?? i.status} />}
                actions={
                  <IconButton
                    aria-label={`Xem phiếu ${i.taskNo}`}
                    title="Xem chi tiết"
                    onClick={() => setSelected({ id: i.id, warehouseId: i.warehouseId })}
                  >
                    <Eye aria-hidden="true" className="size-4" />
                  </IconButton>
                }
              >
                <RecordSummaryBody
                  fields={[
                    {
                      label: 'Mặt hàng',
                      value: `${i.items.length} dòng · ${i.items.map((l) => l.sku.skuCode).join(', ')}`,
                    },
                    { label: 'Tạo lúc', value: new Date(i.createdAt).toLocaleString('vi-VN') },
                  ]}
                />
              </RecordSummary>
            )}
          />
        </>
      )}
      {creating && (
        <WarehouseActionDialog
          warehouseId={warehouseId}
          permission={permission}
          title="Tạo phiếu vận hành"
          onClose={() => setCreating(false)}
        >
          {(id) => (
            <MovementDocumentEditor
              kind={kind}
              warehouseId={id}
              onClose={() => setCreating(false)}
              onSaved={async () => {
                setCreating(false);
                await r.reload();
              }}
            />
          )}
        </WarehouseActionDialog>
      )}
      {selected !== null && (
        <MovementDocumentDetail
          kind={kind}
          warehouseId={selected.warehouseId}
          id={selected.id}
          onClose={() => setSelected(null)}
          onSaved={r.reload}
        />
      )}
    </>
  );
}
export function PutawayPage() {
  return <WorkflowPage kind={WORKFLOW_KIND.PUTAWAY} />;
}
export function TransferPage() {
  return <WorkflowPage kind={WORKFLOW_KIND.TRANSFER} />;
}
