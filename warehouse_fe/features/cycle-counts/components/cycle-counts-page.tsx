'use client';
import { useCycleCountList } from '../hooks/use-cycle-count-list';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { StockAdjustmentList } from '@/features/stock-adjustments/components/stock-adjustment-list';
import { WarehouseActionDialog } from '@/components/common/warehouse-action-dialog';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { PageHeading } from '@/components/common/page-header';
import { FilterBar } from '@/components/common/filter-bar';
import { DateRangeFilter } from '@/components/common/date-range-filter';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { StatusBadge } from '@/components/common/status-badge';
import { WarehouseBadge } from '@/components/common/warehouse-badge';
import { DataTable } from '@/components/ui/data-table';
import { IconButton } from '@/components/ui/button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Eye, Plus } from 'lucide-react';
import { countLocations } from '../utils/cycle-count.utils';
import { COUNT_STATUSES } from '../cycle-count.constants';
import { CountStartDialog } from './count-start-dialog';
import { CountDetailDialog } from './count-detail-dialog';
export function CycleCountsPage() {
  const { user, workingWarehouse } = useWmsSession();
  return (
    <WarehouseCounts
      key={`${user.id}:${workingWarehouse.key}`}
      warehouseId={workingWarehouse.id ? Number(workingWarehouse.id) : undefined}
    />
  );
}
function WarehouseCounts({ warehouseId }: { warehouseId?: number }) {
  const {
    can,
    workingWarehouse,
    status,
    setStatus,
    locationId,
    setLocation,
    fromDate,
    setFrom,
    toDate,
    setTo,
    page,
    setPage,
    limit,
    setLimit,
    create,
    setCreate,
    selected,
    setSelected,
    catalogs,
    dateError,
    r,
    update,
  } = useCycleCountList({ warehouseId });

  return (
    <>
      <PageHeading
        eyebrow="Kiểm kê"
        title="Kiểm kê & Phiếu chênh lệch"
        description={`${workingWarehouse.name} · Kiểm đếm, xét duyệt chênh lệch và giải phóng khóa vị trí.`}
        action={
          <div className="flex flex-wrap gap-2">
            <PrimaryButton
              disabled={!can(PERMISSION.STOCK.ADJUST) || !can(PERMISSION.LOCATION.READ)}
              onClick={() => setCreate(true)}
            >
              <Plus aria-hidden="true" className="size-4" /> Bắt đầu kiểm kê
            </PrimaryButton>
          </div>
        }
      />
      {!can(PERMISSION.STOCK.READ) ? (
        <p>Bạn chưa có quyền kiểm kê và điều chỉnh tồn.</p>
      ) : (
        <>
          <FilterBar
            inlineFilters
            hideSearch
            query=""
            onQueryChange={() => {}}
            placeholder="Lọc bằng trạng thái, vị trí và ngày tạo"
            additionalActiveCount={Number(Boolean(fromDate || toDate))}
            resultCount={r.data?.pagination.total ?? 0}
            onClear={() => {
              setStatus('');
              setLocation('');
              setFrom('');
              setTo('');
              setPage(1);
            }}
            selects={[
              {
                label: 'Trạng thái',
                value: status,
                onChange: update(setStatus),
                options: [
                  { value: '', label: 'Tất cả trạng thái' },
                  ...Object.entries(COUNT_STATUSES).map(([value, label]) => ({ value, label })),
                ],
              },
              ...(catalogs.locations.data
                ? [
                    {
                      label: 'Phạm vi kiểm kê',
                      value: locationId,
                      onChange: update(setLocation),
                      options: [
                        { value: '', label: 'Tất cả vị trí' },
                        ...countLocations(catalogs.locations.data, warehouseId).map((l) => ({
                          value: String(l.id),
                          label: l.fullPath || l.code,
                        })),
                      ],
                    },
                  ]
                : []),
            ]}
          >
            <DateRangeFilter
              compact
              label="Ngày tạo"
              from={fromDate}
              to={toDate}
              onFromChange={update(setFrom)}
              onToChange={update(setTo)}
            />
          </FilterBar>
          <WorkflowFeedback
            error={dateError || r.error}
            onRetry={dateError ? undefined : () => void r.reload()}
          />
          <WorkflowFeedback
            error={catalogs.locations.error}
            onRetry={() => void catalogs.locations.reload()}
          />
          <DataTable
            title="Danh sách đợt kiểm kê"
            onRefresh={() => void r.reload()}
            items={r.data?.items ?? []}
            loading={r.loading}
            getKey={(c) => c.id}
            emptyText="Chưa có đợt kiểm kê phù hợp."
            columns={[
              {
                id: 'warehouse',
                header: 'Kho',
                render: (c) => <WarehouseBadge warehouseId={c.warehouseId} />,
              },
              {
                id: 'id',
                header: 'Đợt / Phạm vi',
                render: (c) => (
                  <>
                    <strong>#{c.id}</strong>
                    <p>{c.locationCode}</p>
                  </>
                ),
              },
              {
                id: 'state',
                header: 'Trạng thái',
                render: (c) => <StatusBadge status={COUNT_STATUSES[c.status]} />,
              },
              { id: 'items', header: 'Dòng tồn', render: (c) => c.itemCount },
              {
                id: 'adjustment',
                header: 'Phiếu chênh lệch',
                render: (c) => (c.adjustment ? `#${c.adjustment.id}` : '—'),
              },
              {
                id: 'audit',
                header: 'Người tạo / Ngày tạo',
                render: (c) => (
                  <>
                    {c.createdByName}
                    <p>{new Date(c.createdAt).toLocaleString('vi-VN')}</p>
                  </>
                ),
              },
              {
                id: 'open',
                header: 'Thao tác',
                truncate: false,
                render: (c) => (
                  <IconButton
                    aria-label={`Xem đợt kiểm kê #${c.id}`}
                    title="Xem chi tiết"
                    onClick={() => setSelected({ id: c.id, warehouseId: Number(c.warehouseId) })}
                  >
                    <Eye aria-hidden="true" className="size-4" />
                  </IconButton>
                ),
              },
            ]}
            renderMobile={(c) => (
              <RecordSummary
                title={`Đợt kiểm kê #${c.id}`}
                badges={<WarehouseBadge warehouseId={c.warehouseId} />}
                status={<StatusBadge status={COUNT_STATUSES[c.status]} />}
                actions={
                  <IconButton
                    aria-label={`Xem đợt kiểm kê #${c.id}`}
                    title="Xem chi tiết"
                    onClick={() => setSelected({ id: c.id, warehouseId: Number(c.warehouseId) })}
                  >
                    <Eye aria-hidden="true" className="size-4" />
                  </IconButton>
                }
              >
                <RecordSummaryBody
                  fields={[
                    { label: 'Phạm vi', value: c.locationCode },
                    { label: 'Dòng tồn', value: c.itemCount },
                    { label: 'Người tạo', value: c.createdByName },
                    { label: 'Tạo lúc', value: new Date(c.createdAt).toLocaleString('vi-VN') },
                  ]}
                />
              </RecordSummary>
            )}
            pagination={{
              total: r.data?.pagination.total ?? 0,
              page,
              pageSize: limit,
              onPageChange: setPage,
              onPageSizeChange: (n) => {
                setLimit(n);
                setPage(1);
              },
            }}
          />
        </>
      )}
      <StockAdjustmentList warehouseId={warehouseId} />
      {create && (
        <WarehouseActionDialog
          warehouseId={warehouseId}
          permission={PERMISSION.STOCK.ADJUST}
          title="Bắt đầu kiểm kê"
          onClose={() => setCreate(false)}
        >
          {(id) => (
            <CountStartDialog
              warehouseId={id}
              onClose={() => setCreate(false)}
              onSaved={() => r.reload()}
            />
          )}
        </WarehouseActionDialog>
      )}
      {selected && (
        <CountDetailDialog
          key={`${selected.warehouseId}:${selected.id}`}
          id={selected.id}
          warehouseId={selected.warehouseId}
          onClose={() => setSelected(null)}
          onSaved={() => r.reload()}
        />
      )}
    </>
  );
}
