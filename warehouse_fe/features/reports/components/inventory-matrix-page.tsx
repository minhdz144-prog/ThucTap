'use client';
import { useInventoryMatrix } from '../hooks/use-inventory-matrix';
import { LocationPath } from '@/components/common/location-path';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { EXPIRY_RISK, PERMISSION } from '@/constants';
import { StatusBadge } from '@/components/common/status-badge';
import { WarehouseBadge } from '@/components/common/warehouse-badge';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { useWmsSession } from '@/features/auth/context/session-context';
import { PageHeading } from '@/components/common/page-header';
import { StatCards } from '@/components/common/stat-card';
import { FilterBar } from '@/components/common/filter-bar';
import { DataTable } from '@/components/ui/data-table';
import { LedgerDetailButton } from '@/features/ledger/components/ledger-detail-button';
import { reportQuantity as qty } from '../utils/report.utils';
import { ExpirySummary } from './expiry-summary';
import { EXPIRY_OPTIONS, expiryBadge } from '../utils/expiry.utils';
import type { ExpiryRisk } from '../types/report.types';
export function InventoryMatrixPage({
  initialRisk = EXPIRY_RISK.ALL,
}: {
  initialRisk?: ExpiryRisk;
}) {
  const { user, workingWarehouse } = useWmsSession();
  return (
    <Matrix
      key={`${user.id}:${workingWarehouse.key}:${initialRisk}`}
      warehouseId={workingWarehouse.id ? Number(workingWarehouse.id) : undefined}
      initialRisk={initialRisk}
    />
  );
}
function Matrix({ warehouseId, initialRisk }: { warehouseId?: number; initialRisk: ExpiryRisk }) {
  const { can, workingWarehouse, f, expiryRisk, setExpiryRisk, search, resource, summary } =
    useInventoryMatrix({ warehouseId, initialRisk });

  return (
    <>
      <PageHeading
        eyebrow="Báo cáo"
        title="Ma trận tồn kho theo ô kệ & lô"
        description={`${workingWarehouse.name} · Mỗi dòng thể hiện tồn của một SKU/lô tại một vị trí. Số lượng theo đơn vị cơ sở.`}
      />
      {!can(PERMISSION.REPORT.READ) ? (
        <p>Bạn chưa có quyền xem báo cáo.</p>
      ) : (
        <>
          <StatCards
            items={[
              { label: 'Tổng tồn', value: qty(summary?.totalWarehouseStock) },
              { label: 'Đang giữ', value: qty(summary?.totalReserved), tone: 'orange' },
              { label: 'Tồn khả dụng', value: qty(summary?.totalAvailable), tone: 'green' },
              {
                label: 'SKU / Lô',
                value: summary ? `${summary.totalSkus} / ${summary.totalLots}` : '—',
              },
            ]}
          />
          <ExpirySummary summary={summary} />
          <FilterBar
            query={search}
            onQueryChange={f.update(f.setSearch)}
            placeholder="Tìm SKU, tên hàng, lô, ô kệ…"
            resultCount={resource.data?.pagination.total ?? 0}
            selects={[
              ...f.selects,
              {
                label: 'Hạn dùng',
                value: expiryRisk,
                onChange: (value) => {
                  setExpiryRisk(value as ExpiryRisk);
                  f.setPage(1);
                },
                options: EXPIRY_OPTIONS,
              },
            ]}
          />
          {f.filterError && (
            <WorkflowFeedback
              error={f.filterError ? 'Không tải được lựa chọn lọc: ' + f.filterError : undefined}
              onRetry={f.retryOptions}
            />
          )}
          {resource.error && (
            <WorkflowFeedback error={resource.error} onRetry={() => void resource.reload()} />
          )}
          <DataTable
            title="Danh sách tồn kho theo ô kệ và lô"
            onRefresh={() => void resource.reload()}
            items={resource.data?.items ?? []}
            getKey={(r) => r.inventoryId}
            loading={resource.loading}
            columns={[
              {
                id: 'warehouse',
                detailOnly: true,
                header: 'Kho',
                render: (r) => <WarehouseBadge name={r.warehouseName} />,
              },
              {
                id: 'bin',
                header: 'Ô kệ',
                weight: 2,
                render: (r) => <LocationPath path={r.location.fullPath || r.location.code} />,
              },
              {
                id: 'sku',
                header: 'Mặt hàng',
                weight: 2,
                render: (r) => `${r.sku.skuCode} · ${r.sku.name}`,
              },
              {
                id: 'lot',
                detailOnly: true,
                header: 'Lô',
                render: (r) => r.lot?.lotNo ?? 'Không có lô',
              },
              {
                id: 'expiry',
                header: 'Hạn dùng',
                render: (r) => (
                  <>
                    {r.lot?.expiryDate?.slice(0, 10) ?? '—'}
                    <div className="mt-1">
                      <StatusBadge {...expiryBadge(r.lot?.daysUntilExpiry)} />
                    </div>
                  </>
                ),
              },
              {
                id: 'stock',
                priority: 2,
                header: 'Số lượng',
                weight: 1.5,
                render: (r) => (
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs tabular-nums">
                    <dt className="text-muted-foreground">Tồn thực tế</dt>
                    <dd className="text-right font-semibold">{qty(r.qtyOnHand)}</dd>
                    <dt className="text-muted-foreground">Đang giữ</dt>
                    <dd className="text-right">{qty(r.qtyReserved)}</dd>
                    <dt className="text-muted-foreground">Khả dụng</dt>
                    <dd className="text-right font-semibold text-primary">{qty(r.qtyAvailable)}</dd>
                  </dl>
                ),
              },
              {
                id: 'ledger',
                priority: 2,
                header: 'Thẻ kho',
                render: (r) => <LedgerDetailButton row={r} />,
              },
            ]}
            renderMobile={(r) => (
              <RecordSummary
                title={r.sku.name}
                subtitle={<span className="font-mono">{r.sku.skuCode}</span>}
                badges={<WarehouseBadge name={r.warehouseName} />}
                status={<StatusBadge {...expiryBadge(r.lot?.daysUntilExpiry)} />}
                actions={<LedgerDetailButton row={r} />}
              >
                <RecordSummaryBody
                  fields={[
                    { label: 'Lô', value: r.lot?.lotNo ?? 'Không có lô' },
                    { label: 'Vị trí', value: r.location.fullPath || r.location.code },
                    { label: 'Hạn dùng', value: r.lot?.expiryDate?.slice(0, 10) ?? '—' },
                  ]}
                  metrics={[
                    { label: 'Tổng tồn', value: qty(r.qtyOnHand) },
                    { label: 'Giữ chỗ', value: qty(r.qtyReserved) },
                    { label: 'Khả dụng', value: qty(r.qtyAvailable), tone: 'success' },
                  ]}
                />
              </RecordSummary>
            )}
            pagination={f.pagination(resource.data?.pagination.total ?? 0)}
          />
        </>
      )}
    </>
  );
}
