'use client';
import { LocationPath } from '@/components/common/location-path';
import { LOCALE } from '@/constants';
import type { ComponentProps } from 'react';
import { WarehouseBadge } from '@/components/common/warehouse-badge';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { DataTable } from '@/components/ui/data-table';
import { ledgerNote, reportQuantity as qty } from '@/features/reports/utils/report.utils';
import type { LedgerEntry } from '@/features/reports/types/report.types';

export function LedgerTable({
  entries,
  loading,
  onRefresh,
  pagination,
}: {
  entries: LedgerEntry[];
  loading: boolean;
  onRefresh: () => void;
  pagination: ComponentProps<typeof DataTable<LedgerEntry>>['pagination'];
}) {
  return (
    <DataTable
      title="Sổ chi tiết hàng hóa · Tồn trước/sau của SKU/lô tại ô, không phải tổng toàn kho"
      onRefresh={onRefresh}
      items={entries}
      getKey={(e) => e.id}
      loading={loading}
      columns={[
        {
          id: 'reference',
          weight: 1.6,
          header: 'Mã chứng từ',
          truncate: false,
          render: (e) => (
            <div className="min-w-0 whitespace-normal break-all text-left">
              <strong className="block font-mono text-xs">{e.referenceId ?? '—'}</strong>
              <span className="text-xs text-muted-foreground">{e.referenceType?.name ?? ''}</span>
              {e.referenceLineId && (
                <span className="block text-[11px] text-muted-foreground">
                  Dòng: {e.referenceLineId}
                </span>
              )}
              {e.reversalOfId && (
                <span className="block text-[11px] text-muted-foreground">
                  Đảo: #{e.reversalOfId}
                </span>
              )}
            </div>
          ),
        },
        {
          id: 'movement',
          header: 'Loại biến động',
          truncate: false,
          render: (e) => (
            <div className="min-w-0 whitespace-normal text-left">
              {e.movementType.name}
              <span className="block font-mono text-[10px] text-muted-foreground">
                {e.movementType.code}
              </span>
            </div>
          ),
        },
        {
          id: 'quantity',
          header: 'Tồn tại ô / lô',
          weight: 1.3,
          render: (e) => (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs tabular-nums">
              <dt className="text-muted-foreground">Trước</dt>
              <dd className="text-right">{qty(e.qtyBefore)}</dd>
              <dt className="text-muted-foreground">Thay đổi</dt>
              <dd
                className={
                  e.qtyChange < 0 ? 'text-right text-red-700' : 'text-right text-green-800'
                }
              >
                {e.qtyChange > 0 ? '+' : ''}
                {qty(e.qtyChange)}
              </dd>
              <dt className="text-muted-foreground">Sau</dt>
              <dd className="rounded bg-[#E7F4ED] px-1 text-right font-bold text-[#185B3D]">
                {qty(e.qtyAfter)}
              </dd>
            </dl>
          ),
        },
        {
          id: 'sku',
          weight: 1.7,
          header: 'Mặt hàng',
          truncate: false,
          render: (e) => (
            <div className="min-w-0 whitespace-normal text-left">
              <strong className="block text-xs">{e.sku.skuCode}</strong>
              <span className="text-xs text-muted-foreground">{e.sku.name}</span>
            </div>
          ),
        },
        {
          id: 'location',
          detailOnly: true,
          weight: 2,
          header: 'Ô kệ / Lô',
          truncate: false,
          render: (e) => (
            <div className="min-w-0 space-y-1">
              <LocationPath path={e.location.fullPath || e.location.code} />
              <span className="text-xs text-muted-foreground">{e.lot?.lotNo ?? '—'}</span>
            </div>
          ),
        },
        {
          id: 'date',
          priority: 1,
          header: 'Thời gian',
          render: (e) => new Date(e.createdAt).toLocaleString(LOCALE.VI),
        },
        {
          id: 'warehouse',
          detailOnly: true,
          header: 'Kho',
          render: (e) => <WarehouseBadge warehouseId={e.warehouseId} />,
        },
        { id: 'note', detailOnly: true, weight: 1.5, header: 'Ghi chú', render: ledgerNote },
      ]}
      renderMobile={(e) => (
        <RecordSummary
          title={e.sku.name}
          subtitle={<span className="font-mono">{e.sku.skuCode}</span>}
          badges={<WarehouseBadge warehouseId={e.warehouseId} />}
          status={<span className="text-xs font-medium text-[#425047]">{e.movementType.name}</span>}
        >
          <RecordSummaryBody
            fields={[
              { label: 'Thời gian', value: new Date(e.createdAt).toLocaleString(LOCALE.VI) },
              { label: 'Vị trí', value: e.location.fullPath || e.location.code },
              { label: 'Lô', value: e.lot?.lotNo ?? 'Không có lô' },
              { label: 'Chứng từ', value: e.referenceId ?? '—' },
              ...(e.referenceLineId ? [{ label: 'Dòng chứng từ', value: e.referenceLineId }] : []),
              ...(e.reversalOfId ? [{ label: 'Đảo giao dịch', value: `#${e.reversalOfId}` }] : []),
              ...(ledgerNote(e) !== '—' ? [{ label: 'Ghi chú', value: ledgerNote(e) }] : []),
            ]}
            metrics={[
              { label: 'Tồn trước', value: qty(e.qtyBefore) },
              {
                label: 'Thay đổi',
                value: `${e.qtyChange > 0 ? '+' : ''}${qty(e.qtyChange)}`,
                tone: e.qtyChange < 0 ? 'danger' : 'success',
              },
              { label: 'Tồn sau', value: qty(e.qtyAfter) },
            ]}
          />
        </RecordSummary>
      )}
      pagination={pagination}
    />
  );
}
