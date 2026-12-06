'use client';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';

import { SKU_STATUS_LABELS } from '@/constants';

import { IconButton } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/common/status-badge';
import type { Sku } from '@/features/master-data/types/master-data.types';
import { Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { SkuLabelButton } from './sku-label-button';

function statusLabel(status: Sku['status']): string {
  return SKU_STATUS_LABELS[status];
}

export function SkuTable({
  items,
  loading,
  canUpdate,
  onEdit,
  onRefresh,
  empty,
}: {
  items: Sku[];
  loading: boolean;
  canUpdate: boolean;
  onEdit: (sku: Sku) => void;
  onRefresh: () => void;
  empty?: ReactNode;
}) {
  const editTitle = canUpdate ? undefined : 'Bạn chưa có quyền sửa SKU';
  return (
    <DataTable
      items={items}
      getKey={(sku) => sku.id}
      loading={loading}
      emptyText="Chưa có SKU nào."
      empty={empty}
      title="Danh sách SKU"
      onRefresh={onRefresh}
      columns={[
        {
          id: 'code',
          weight: 1.4,
          header: 'Mã mặt hàng',
          className: 'font-mono font-semibold text-[#354239]',
          render: (sku) => sku.skuCode,
        },
        {
          id: 'name',
          weight: 2,
          header: 'Nông sản / Danh mục',
          render: (sku) => (
            <>
              <p className="font-semibold text-[#26332B]">{sku.name}</p>
              <p className="mt-0.5 text-xs text-[#879189]">
                {sku.category?.name ?? 'Chưa phân loại'}
              </p>
            </>
          ),
        },
        {
          id: 'tracking',
          detailOnly: true,
          weight: 1.3,
          header: 'Theo dõi',
          className: 'text-xs text-[#647068]',
          render: (sku) => (
            <>
              {sku.isLotTracked ? 'Theo lô' : 'Không theo lô'} ·{' '}
              {sku.isExpiryTracked ? 'Theo hạn' : 'Không theo hạn'}
            </>
          ),
        },
        {
          id: 'shelf-life',
          detailOnly: true,
          header: 'Hạn mặc định',
          render: (sku) => (sku.defaultShelfLifeDays ? `${sku.defaultShelfLifeDays} ngày` : '—'),
        },
        {
          id: 'barcodes',
          detailOnly: true,
          header: 'Mã vạch',
          render: (sku) => sku.barcodes?.length ?? 0,
        },
        {
          id: 'status',
          priority: 2,
          header: 'Trạng thái',
          render: (sku) => <StatusBadge status={statusLabel(sku.status)} />,
        },
        {
          id: 'action',
          weight: 1.2,
          header: 'Thao tác',
          truncate: false,
          render: (sku) => (
            <div className="flex items-center justify-center">
              <SkuLabelButton sku={sku} />
              <IconButton
                tone="neutral"
                aria-label={`Sửa ${sku.name}`}
                disabled={!canUpdate}
                title={editTitle}
                onClick={() => onEdit(sku)}
              >
                <Pencil className="size-4" />
              </IconButton>
            </div>
          ),
        },
      ]}
      renderMobile={(sku) => (
        <RecordSummary
          title={sku.name}
          subtitle={sku.skuCode}
          status={<StatusBadge status={statusLabel(sku.status)} />}
          actions={
            <div className="flex items-center">
              <SkuLabelButton sku={sku} />
              <IconButton
                aria-label={`Sửa ${sku.name}`}
                disabled={!canUpdate}
                title={editTitle}
                onClick={() => onEdit(sku)}
              >
                <Pencil aria-hidden="true" className="size-4" />
              </IconButton>
            </div>
          }
        >
          <RecordSummaryBody
            fields={[
              { label: 'Danh mục', value: sku.category?.name ?? 'Chưa phân loại' },
              { label: 'Mã vạch', value: sku.barcodes?.length ?? 0 },
              {
                label: 'Theo dõi',
                value: `${sku.isLotTracked ? 'Theo lô' : 'Không theo lô'} · ${sku.isExpiryTracked ? 'Theo hạn' : 'Không theo hạn'}`,
              },
            ]}
          />
        </RecordSummary>
      )}
    />
  );
}
