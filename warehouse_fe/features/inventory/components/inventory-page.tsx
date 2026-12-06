'use client';
import { useInventoryPage } from '../hooks/use-inventory-page';
import { LocationPath } from '@/components/common/location-path';
import { CsvExportButton } from '@/components/common/csv-export-button';
import { QuickAdjustmentButton } from '@/features/stock-adjustments/components/quick-adjustment-button';
import { FILTER_LABEL, EXPIRY_STATUS, PERMISSION } from '@/constants';
import { ExpiryCell } from '@/components/common/expiry-cell';
import { RecordsPage } from '@/components/common/records-page';
import { RecordSummaryBody } from '@/components/common/record-summary';
import { StatusBadge } from '@/components/common/status-badge';
import { InventoryRelocationButton } from './inventory-relocation-button';
import { InventoryDetailButton } from './inventory-detail-button';

export function InventoryPage() {
  const {
    can,
    workingWarehouse,
    state,
    list,
    overview,
    reload,
    balances,
    rows,
    loading,
    error,
    summary,
    totalLots,
    nearExpiryLots,
    expiredLots,
    expiryOptions,
    stockOptions,
  } = useInventoryPage();

  return (
    <RecordsPage
      detailsProvided
      action={
        <CsvExportButton
          endpoint="/inventory/export"
          filters={{ ...state.filters, warehouseId: workingWarehouse.id ?? undefined }}
        />
      }
      eyebrow="Tồn kho theo lô"
      title="Tồn kho nông sản"
      description="Theo dõi tồn kho theo FEFO. Các chỉ số lô được tính trên toàn bộ kết quả đang lọc."
      stats={[
        {
          label: 'Tổng lô hàng',
          value: overview.isPending ? 'Đang tải…' : overview.error ? '—' : String(totalLots),
        },
        {
          label: EXPIRY_STATUS.VALID,
          value: overview.isPending
            ? 'Đang tải…'
            : overview.error
              ? '—'
              : `${summary?.validLots ?? 0} lô`,
          tone: 'green',
        },
        {
          label: EXPIRY_STATUS.NEAR,
          value: overview.isPending ? 'Đang tải…' : overview.error ? '—' : `${nearExpiryLots} lô`,
          note: 'Trong 7 ngày tới',
          tone: 'orange',
        },
        {
          label: EXPIRY_STATUS.EXPIRED,
          value: overview.isPending ? 'Đang tải…' : overview.error ? '—' : `${expiredLots} lô`,
          note: 'Cần cách ly',
          tone: 'orange',
        },
      ]}
      rows={rows}
      rowKey="id"
      total={list.data?.pagination.total ?? 0}
      loading={loading}
      error={error}
      searchPlaceholder="Tìm mã hàng, nông sản, lô hoặc vị trí…"
      searchKeys={['code', 'product', 'category', 'batch', 'location']}
      statusKey="expiryStatus"
      serverState={{
        additionalActiveCount:
          Number(Boolean(state.filters.locationId)) + Number(Boolean(state.filters.skuId)),
        toolbar:
          state.filters.locationId || state.filters.skuId ? (
            <span className="text-xs text-primary">
              {state.filters.locationId ? `Đang lọc vị trí #${state.filters.locationId}` : ''}
              {state.filters.skuId ? ` · SKU #${state.filters.skuId}` : ''}
            </span>
          ) : undefined,
        query: state.query,
        onQueryChange: state.setQuery,
        onClear: state.clear,
        page: state.filters.page,
        pageSize: state.filters.pageSize,
        onPageChange: state.setPage,
        onPageSizeChange: (pageSize) => state.update({ pageSize }),
        selects: [
          {
            label: 'Hạn sử dụng',
            options: expiryOptions,
            value: state.filters.expiry ?? '',
            onChange: (value) =>
              state.update({ expiry: value ? (value as typeof state.filters.expiry) : undefined }),
          },
          {
            label: 'Mức tồn',
            options: stockOptions,
            value: state.filters.stock ?? '',
            onChange: (value) =>
              state.update({ stock: value ? (value as typeof state.filters.stock) : undefined }),
          },
          ...(can(PERMISSION.SKU.READ)
            ? [
                {
                  label: 'Danh mục',
                  options: [
                    { value: '', label: FILTER_LABEL.ALL_CATEGORIES },
                    { value: '__none__', label: 'Chưa phân loại' },
                    ...(summary?.categories ?? []).map((name) => ({ value: name, label: name })),
                  ],
                  value: state.filters.category ?? '',
                  onChange: (value: string) => state.update({ category: value || undefined }),
                },
              ]
            : []),
          {
            label: 'Sắp xếp',
            options: [
              { value: 'updated', label: 'Cập nhật mới nhất' },
              { value: 'expiry', label: 'Hạn dùng tăng dần' },
              { value: 'sku', label: 'Theo mã hàng' },
            ],
            value: state.filters.sort ?? 'updated',
            defaultValue: 'updated',
            onChange: (value) => state.update({ sort: value as typeof state.filters.sort }),
          },
        ],
      }}
      columns={[
        {
          label: 'Mã hàng',
          key: 'code',
          detailOnly: true,
          weight: 1.1,
          className: 'font-mono font-semibold',
        },
        {
          label: 'Nông sản / Lô',
          key: 'product',
          priority: 3,
          weight: 2,
          render: (row) => (
            <div>
              <p className="line-clamp-2 font-medium text-[#26332B]">{row.product}</p>
              <p className="font-mono text-xs">
                {row.code} · {row.batch}
              </p>
              <p className="mt-0.5 text-xs text-[#879189]">{row.category}</p>
            </div>
          ),
        },
        {
          label: 'Vị trí',
          key: 'location',
          renderDetail: (row) => <LocationPath path={row.location} />,
          priority: 2,
          truncate: false,
          weight: 2,
          className: 'whitespace-normal',
          render: (row) => (
            <span title={row.location} className="font-mono">
              {row.location.split('/').filter(Boolean).at(-1) || row.location}
            </span>
          ),
        },
        {
          label: 'Số lượng',
          key: 'total',
          priority: 2,
          weight: 1.5,
          render: (row) => (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs tabular-nums">
              <dt className="text-muted-foreground">Tổng tồn</dt>
              <dd className="text-right font-semibold">{row.total}</dd>
              <dt className="text-muted-foreground">Khả dụng</dt>
              <dd className="text-right font-semibold text-primary">{row.available}</dd>
              <dt className="text-muted-foreground">Giữ chỗ</dt>
              <dd className="text-right">{row.reserved}</dd>
            </dl>
          ),
        },
        {
          label: 'Hạn sử dụng',
          key: 'expiryDate',
          priority: 1,
          render: (row) => <ExpiryCell date={row.expiryDate} status={row.expiryStatus} />,
        },
        {
          label: 'Mức tồn',
          detailOnly: true,
          key: 'status',
          render: (row) => <StatusBadge status={row.status} />,
        },
        {
          label: 'Thao tác',
          key: 'id',
          weight: 1.4,
          render: (row) => (
            <div className="flex flex-wrap items-center justify-center gap-1">
              <InventoryDetailButton id={row.id} />
              <QuickAdjustmentButton id={row.id} onSaved={reload} />
              {balances.find((balance) => String(balance.id) === row.id) && (
                <InventoryRelocationButton
                  balance={balances.find((balance) => String(balance.id) === row.id)!}
                  locations={[]}
                  onMoved={() => void reload()}
                />
              )}
            </div>
          ),
        },
      ]}
      mobileTitle={(row) => row.code}
      mobileSubtitle={(row) => row.product}
      mobileMeta={(row) => (
        <RecordSummaryBody
          fields={[
            { label: 'Lô', value: row.batch },
            { label: 'Vị trí', value: row.location },
            { label: 'Hạn dùng', value: row.expiryDate },
            { label: 'Mức tồn', value: row.status },
          ]}
          metrics={[
            { label: 'Tổng tồn', value: row.total },
            { label: 'Giữ chỗ', value: row.reserved },
            { label: 'Khả dụng', value: row.available, tone: 'success' },
          ]}
        />
      )}
      mobileAction={(row) => (
        <div className="flex items-center">
          <InventoryDetailButton id={row.id} />
          <QuickAdjustmentButton id={row.id} onSaved={reload} />
          {balances.find((balance) => String(balance.id) === row.id) && (
            <InventoryRelocationButton
              balance={balances.find((balance) => String(balance.id) === row.id)!}
              locations={[]}
              onMoved={() => void reload()}
            />
          )}
        </div>
      )}
    />
  );
}
