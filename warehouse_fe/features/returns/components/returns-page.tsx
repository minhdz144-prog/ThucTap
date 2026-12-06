'use client';
import { useReturnsList } from '../hooks/use-returns-list';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { RecordCode } from '@/components/common/record-code';
import { WarehouseActionDialog } from '@/components/common/warehouse-action-dialog';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { PageHeading } from '@/components/common/page-header';
import { FilterBar } from '@/components/common/filter-bar';
import { DateRangeFilter } from '@/components/common/date-range-filter';
import { IconButton } from '@/components/ui/button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Eye, Plus } from 'lucide-react';
import { StatusBadge } from '@/components/common/status-badge';
import { WarehouseBadge } from '@/components/common/warehouse-badge';
import { DataTable } from '@/components/ui/data-table';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { reportQuantity } from '@/features/reports/utils/report.utils';
import { RETURN_STATUS_LABELS } from '../return.constants';
import { ReturnCreateDialog } from './return-create-dialog';
import { ReturnDetailDialog } from './return-detail-dialog';
export function ReturnsPage() {
  const { user, workingWarehouse } = useWmsSession();
  return (
    <WarehouseReturns
      key={`${user.id}:${workingWarehouse.key}`}
      warehouseId={workingWarehouse.id ? Number(workingWarehouse.id) : undefined}
    />
  );
}
function WarehouseReturns({ warehouseId }: { warehouseId?: number }) {
  const {
    can,
    workingWarehouse,
    f,
    search,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    create,
    setCreate,
    selected,
    setSelected,
    dateError,
    resource,
  } = useReturnsList({ warehouseId });

  return (
    <>
      <PageHeading
        eyebrow="Trả hàng"
        title="Trả hàng & QC"
        description={`${workingWarehouse.name} · Tiếp nhận, kiểm tra và xử lý hàng trả theo đơn đã giao.`}
        action={
          <PrimaryButton
            disabled={!can(PERMISSION.OUTBOUND.RETURN)}
            onClick={() => setCreate(true)}
          >
            <Plus aria-hidden="true" className="size-4" /> Tiếp nhận hàng trả
          </PrimaryButton>
        }
      />
      <WorkflowFeedback
        error={dateError || resource.error}
        onRetry={dateError ? undefined : () => void resource.reload()}
      />
      {!can(PERMISSION.REPORT.READ) && (
        <p className="mb-3 text-sm">Bạn chưa có quyền xem danh sách phiếu trả.</p>
      )}
      {can(PERMISSION.REPORT.READ) && (
        <>
          <FilterBar
            compact
            selects={f.selects}
            query={search}
            onQueryChange={f.update(f.setSearch)}
            onClear={() => {
              f.setSearch('');
              f.setSku('');
              f.setLocation('');
              setFromDate('');
              setToDate('');
              f.setPage(1);
            }}
            placeholder="Tìm mã phiếu, mã đơn, SKU…"
            additionalActiveCount={Number(Boolean(fromDate || toDate))}
            resultCount={resource.data?.pagination.total ?? 0}
          >
            <DateRangeFilter
              label="Ngày tiếp nhận"
              from={fromDate}
              to={toDate}
              onFromChange={f.update(setFromDate)}
              onToChange={f.update(setToDate)}
            />
          </FilterBar>
          <WorkflowFeedback error={f.filterError} onRetry={f.retryOptions} />
          <DataTable
            detailsProvided
            title="Danh sách phiếu trả hàng"
            onRefresh={() => void resource.reload()}
            items={resource.data?.items ?? []}
            loading={resource.loading}
            getKey={(r) => `${r.warehouseId}:${r.returnNo}`}
            emptyText="Chưa có phiếu trả trong kho."
            columns={[
              {
                id: 'warehouse',
                header: 'Kho',
                render: (r) => <WarehouseBadge warehouseId={r.warehouseId} />,
              },
              {
                id: 'no',
                header: 'Phiếu / Đơn gốc',
                render: (r) => (
                  <>
                    <strong>{r.returnNo}</strong>
                    <p>{r.originalOrderNo ?? 'Chưa liên kết đơn'}</p>
                  </>
                ),
              },
              {
                id: 'qty',
                header: 'Lượng nhận',
                render: (r) =>
                  reportQuantity(r.items.reduce((sum, i) => sum + i.returnedQuantity, 0)),
              },
              {
                id: 'state',
                header: 'Trạng thái',
                render: (r) => (
                  <StatusBadge
                    status={r.legacyUnlinked ? 'Cần đối soát' : RETURN_STATUS_LABELS[r.status]}
                  />
                ),
              },
              {
                id: 'time',
                header: 'Tiếp nhận',
                render: (r) => (
                  <>
                    {r.createdBy.username}
                    <p>{new Date(r.receivedAt).toLocaleString('vi-VN')}</p>
                  </>
                ),
              },
              {
                id: 'open',
                header: 'Thao tác',
                truncate: false,
                render: (r) => (
                  <IconButton
                    aria-label={`Xem biên bản ${r.returnNo}`}
                    title="Xem biên bản"
                    disabled={!can(PERMISSION.OUTBOUND.RETURN)}
                    onClick={() => setSelected({ no: r.returnNo, warehouseId: r.warehouseId })}
                  >
                    <Eye aria-hidden="true" className="size-4" />
                  </IconButton>
                ),
              },
            ]}
            renderMobile={(r) => (
              <RecordSummary
                title={<RecordCode value={r.returnNo} />}
                badges={<WarehouseBadge warehouseId={r.warehouseId} />}
                status={<StatusBadge status={RETURN_STATUS_LABELS[r.status]} />}
                actions={
                  <IconButton
                    aria-label={`Xem biên bản ${r.returnNo}`}
                    title="Xem biên bản"
                    disabled={!can(PERMISSION.OUTBOUND.RETURN)}
                    onClick={() => setSelected({ no: r.returnNo, warehouseId: r.warehouseId })}
                  >
                    <Eye aria-hidden="true" className="size-4" />
                  </IconButton>
                }
              >
                <RecordSummaryBody
                  fields={[{ label: 'Đơn xuất gốc', value: r.originalOrderNo ?? 'Cần đối soát' }]}
                />
              </RecordSummary>
            )}
            pagination={f.pagination(resource.data?.pagination.total ?? 0)}
          />
        </>
      )}
      {create && (
        <WarehouseActionDialog
          warehouseId={warehouseId}
          permission={PERMISSION.OUTBOUND.RETURN}
          title="Tiếp nhận hàng trả"
          onClose={() => setCreate(false)}
        >
          {(id) => (
            <ReturnCreateDialog
              warehouseId={id}
              open
              onOpenChange={setCreate}
              onSaved={async () => {
                setCreate(false);
                await resource.reload();
              }}
            />
          )}
        </WarehouseActionDialog>
      )}
      {selected && (
        <ReturnDetailDialog
          key={`${selected.warehouseId}:${selected.no}`}
          warehouseId={selected.warehouseId}
          returnNo={selected.no}
          onClose={() => setSelected(null)}
          onSaved={() => resource.reload()}
        />
      )}
    </>
  );
}
