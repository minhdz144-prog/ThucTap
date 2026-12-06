'use client';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';

import { LOCALE, CURRENCY, RECORD_STATUS, STATUS_LABEL } from '@/constants';

import { IconButton } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/common/status-badge';
import type { SkuSupplier } from '@/features/suppliers/types/supplier.types';
import { useTranslation } from 'react-i18next';
import { Pencil, PowerOff } from 'lucide-react';

const currencyFormatter = new Intl.NumberFormat(LOCALE.VI, {
  style: 'currency',
  currency: CURRENCY.VND,
  maximumFractionDigits: 0,
});

export function PriceTable({
  items,
  loading,
  canUpdate,
  onEdit,
  onDeactivate,
}: {
  items: SkuSupplier[];
  loading: boolean;
  canUpdate: boolean;
  onEdit: (price: SkuSupplier) => void;
  onDeactivate: (price: SkuSupplier) => void;
}) {
  const { t } = useTranslation();
  const disabledTitle = canUpdate ? undefined : t('Bạn chưa có quyền sửa bảng giá');
  const actions = (item: SkuSupplier) => (
    <div className="flex items-center gap-1">
      <IconButton
        tone="neutral"
        type="button"
        aria-label={`${t('Chỉnh sửa giá nhập')} · ${item.sku?.skuCode ?? `#${item.skuId}`} · ${item.supplier?.name ?? `#${item.supplierId}`}`}
        onClick={() => onEdit(item)}
        disabled={!canUpdate}
        title={disabledTitle ?? t('Chỉnh sửa')}
      >
        <Pencil aria-hidden="true" className="size-4" />
      </IconButton>
      {item.status === RECORD_STATUS.ACTIVE && (
        <IconButton
          tone="danger"
          type="button"
          aria-label={`${t('Vô hiệu hóa giá nhập')} · ${item.sku?.skuCode ?? `#${item.skuId}`} · ${item.supplier?.name ?? `#${item.supplierId}`}`}
          onClick={() => onDeactivate(item)}
          disabled={!canUpdate}
          title={disabledTitle ?? t('Vô hiệu hóa')}
        >
          <PowerOff aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </div>
  );
  return (
    <DataTable
      items={items}
      getKey={(item) => item.id}
      loading={loading}
      loadingText="Đang tải bảng giá…"
      emptyText="Chưa có dòng bảng giá phù hợp."
      columns={[
        {
          id: 'sku',
          header: 'Mặt hàng',
          render: (item) => (
            <>
              <p className="font-mono font-semibold text-[#354239]">
                {item.sku?.skuCode ?? `#${item.skuId}`}
              </p>
              <p className="mt-0.5 text-xs text-[#879189]">{item.sku?.name ?? '—'}</p>
            </>
          ),
        },
        {
          id: 'supplier',
          header: 'Nhà cung cấp',
          render: (item) => (
            <>
              <p className="font-semibold text-[#26332B]">
                {item.supplier?.name ?? `#${item.supplierId}`}
              </p>
              <p className="mt-0.5 font-mono text-xs text-[#879189]">
                {item.supplier?.code ?? '—'}
              </p>
            </>
          ),
        },
        {
          id: 'supplierSkuCode',
          header: 'Mã SKU phía NCC',
          className: 'font-mono',
          render: (item) => item.supplierSkuCode ?? '—',
        },
        {
          id: 'purchasePrice',
          header: 'Giá nhập',
          className: 'font-bold text-[#21744F]',
          render: (item) => currencyFormatter.format(item.purchasePrice),
        },
        {
          id: 'preferred',
          header: 'Ưu tiên',
          render: (item) => (item.isPreferred ? t('Có') : t('Không')),
        },
        {
          id: 'status',
          header: 'Trạng thái',
          render: (item) => (
            <StatusBadge
              status={
                item.status === RECORD_STATUS.ACTIVE ? STATUS_LABEL.ACTIVE : STATUS_LABEL.INACTIVE
              }
            />
          ),
        },
        { id: 'actions', header: 'Thao tác', render: actions, truncate: false },
      ]}
      renderMobile={(item) => (
        <RecordSummary
          title={item.sku?.name ?? '—'}
          subtitle={item.sku?.skuCode ?? `#${item.skuId}`}
          status={
            <StatusBadge
              status={
                item.status === RECORD_STATUS.ACTIVE ? STATUS_LABEL.ACTIVE : STATUS_LABEL.INACTIVE
              }
            />
          }
          actions={actions(item)}
        >
          <RecordSummaryBody
            fields={[
              { label: 'Nhà cung cấp', value: item.supplier?.name ?? `#${item.supplierId}` },
              {
                label: 'Giá nhập',
                value: (
                  <span className="text-base font-semibold text-[#21744F]">
                    {currencyFormatter.format(item.purchasePrice)}
                  </span>
                ),
              },
            ]}
          />
        </RecordSummary>
      )}
    />
  );
}
