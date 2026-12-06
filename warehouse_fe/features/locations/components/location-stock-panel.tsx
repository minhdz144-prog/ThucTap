'use client';
import { useLocationStockItems } from '../hooks/use-location-stock-items';
import Link from 'next/link';
import { getWmsErrorMessage } from '@/lib/api-error';
import { DataTable } from '@/components/ui/data-table';
import { QuickAdjustmentButton } from '@/features/stock-adjustments/components/quick-adjustment-button';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
export function LocationStockPanel({
  warehouseId,
  locationId,
  readOnly = false,
}: {
  warehouseId: number;
  locationId: number;
  readOnly?: boolean;
}) {
  const { page, setPage, pageSize, setPageSize, allowed, stock } = useLocationStockItems({
    warehouseId,
    locationId,
  });

  if (!allowed)
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Cần quyền xem tồn kho để đọc hàng trong ô.
      </p>
    );
  const unit = (row: NonNullable<typeof stock.data>['items'][number]) =>
    row.sku?.skuUoms?.[0]?.uom.code ?? '—';
  return (
    <section className="mt-3 min-w-0 space-y-2" aria-label="Hàng đang chứa tại ô">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">
          Hàng đang chứa · {stock.data?.pagination.total ?? '…'} dòng
        </h4>
        <Link
          className="text-xs text-primary underline"
          href={`/admin/inventory?locationId=${locationId}`}
        >
          Mở tồn kho tại ô
        </Link>
      </div>
      {stock.error && (
        <WorkflowFeedback
          error={getWmsErrorMessage(stock.error)}
          onRetry={() => void stock.refetch()}
        />
      )}
      {!stock.error && (
        <DataTable
          compact
          header={false}
          title="Tồn theo SKU / lô"
          items={stock.data?.items ?? []}
          loading={stock.isPending}
          getKey={(row) => String(row.id)}
          pagination={{
            total: stock.data?.pagination.total ?? 0,
            page,
            pageSize,
            onPageChange: setPage,
            onPageSizeChange: (value) => {
              setPageSize(value);
              setPage(1);
            },
          }}
          columns={[
            {
              id: 'sku',
              header: 'Mã hàng / Lô',
              weight: 2,
              render: (row) => (
                <>
                  <strong>{row.sku?.skuCode ?? `SKU #${row.skuId}`}</strong>
                  <p>{row.lot?.lotNo ?? 'Không lô'}</p>
                </>
              ),
            },
            {
              id: 'quantity',
              header: 'Tồn / giữ / khả dụng',
              render: (row) =>
                `${row.qtyOnHand} / ${row.qtyReserved} / ${row.qtyAvailable} ${unit(row)}${row.isBlocked ? ' · Chờ duyệt' : ''}`,
            },
            {
              id: 'expiry',
              header: 'HSD',
              render: (row) => row.lot?.expiryDate?.slice(0, 10) ?? '—',
            },
            {
              id: 'actions',
              header: 'Thao tác',
              render: (row) =>
                !readOnly ? (
                  <QuickAdjustmentButton
                    id={String(row.id)}
                    onSaved={async () => {
                      await stock.refetch();
                    }}
                  />
                ) : null,
            },
          ]}
          renderMobile={(row) => (
            <div className="space-y-1 text-xs">
              <p className="font-semibold">
                {row.sku?.skuCode ?? `SKU #${row.skuId}`} · {row.sku?.name}
              </p>
              <p>
                {row.lot?.lotNo ?? 'Không lô'} · HSD {row.lot?.expiryDate?.slice(0, 10) ?? '—'}
              </p>
              <p>
                Tồn {String(row.qtyOnHand)} · Giữ {String(row.qtyReserved)} · Khả dụng{' '}
                {String(row.qtyAvailable)} {unit(row)}
              </p>
              {row.isBlocked && <p className="text-amber-800">Chờ quản lý ký duyệt điều chỉnh</p>}
              {!readOnly && (
                <QuickAdjustmentButton
                  id={String(row.id)}
                  onSaved={async () => {
                    await stock.refetch();
                  }}
                />
              )}
            </div>
          )}
        />
      )}
    </section>
  );
}
