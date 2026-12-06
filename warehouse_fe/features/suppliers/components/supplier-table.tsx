'use client';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';

import { RECORD_STATUS, STATUS_LABEL } from '@/constants';

import { IconButton } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/common/status-badge';
import type { Supplier } from '@/features/suppliers/types/supplier.types';
import { Eye, Link2, Pencil, PowerOff } from 'lucide-react';

function SupplierActions({
  supplier,
  canCreate,
  canUpdate,
  onDetail,
  onLink,
  onEdit,
  onDeactivate,
}: {
  supplier: Supplier;
  canCreate: boolean;
  canUpdate: boolean;
  onDetail: (supplier: Supplier) => void;
  onLink: (supplier: Supplier) => void;
  onEdit: (supplier: Supplier) => void;
  onDeactivate: (supplier: Supplier) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <IconButton
        tone="success"
        type="button"
        aria-label={`Xem chi tiết ${supplier.name}`}
        title="Xem chi tiết"
        onClick={() => onDetail(supplier)}
      >
        <Eye aria-hidden="true" className="size-4" />
      </IconButton>
      <IconButton
        tone="info"
        type="button"
        aria-label={`Liên kết SKU với ${supplier.name}`}
        title={canCreate ? 'Liên kết SKU' : 'Bạn chưa có quyền liên kết SKU'}
        disabled={!canCreate}
        onClick={() => onLink(supplier)}
      >
        <Link2 aria-hidden="true" className="size-4" />
      </IconButton>
      <IconButton
        tone="neutral"
        type="button"
        aria-label={`Chỉnh sửa ${supplier.name}`}
        title={canUpdate ? 'Chỉnh sửa' : 'Bạn chưa có quyền sửa nhà cung cấp'}
        disabled={!canUpdate}
        onClick={() => onEdit(supplier)}
      >
        <Pencil aria-hidden="true" className="size-4" />
      </IconButton>
      {supplier.status === RECORD_STATUS.ACTIVE && (
        <IconButton
          tone="danger"
          type="button"
          aria-label={`Vô hiệu hóa ${supplier.name}`}
          title={canUpdate ? 'Vô hiệu hóa' : 'Bạn chưa có quyền sửa nhà cung cấp'}
          disabled={!canUpdate}
          onClick={() => onDeactivate(supplier)}
        >
          <PowerOff aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </div>
  );
}

export function SupplierTable({
  items,
  loading,
  canCreate,
  canUpdate,
  onDetail,
  onLink,
  onEdit,
  onDeactivate,
}: {
  items: Supplier[];
  loading: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  onDetail: (supplier: Supplier) => void;
  onLink: (supplier: Supplier) => void;
  onEdit: (supplier: Supplier) => void;
  onDeactivate: (supplier: Supplier) => void;
}) {
  return (
    <DataTable
      items={items}
      getKey={(supplier) => supplier.id}
      loading={loading}
      loadingText="Đang tải nhà cung cấp…"
      emptyText="Chưa có nhà cung cấp phù hợp."
      columns={[
        {
          id: 'code',
          header: 'Mã NCC',
          className: 'font-mono font-semibold text-[#354239]',
          render: (supplier) => supplier.code,
        },
        {
          id: 'name',
          weight: 1.8,
          header: 'Nhà cung cấp',
          render: (supplier) => (
            <>
              <p className="font-semibold text-[#26332B]">{supplier.name}</p>
              <p className="mt-0.5 text-xs text-[#879189]">MST: {supplier.taxCode ?? '—'}</p>
            </>
          ),
        },
        {
          id: 'contact',
          weight: 1.5,
          header: 'Liên hệ',
          render: (supplier) => (
            <>
              <p>{supplier.contactName ?? '—'}</p>
              <p className="mt-0.5 text-xs text-[#879189]">
                {supplier.contactPhone ?? supplier.contactEmail ?? 'Chưa có liên hệ'}
              </p>
            </>
          ),
        },
        {
          id: 'address',
          weight: 2,
          header: 'Địa chỉ',
          className: 'max-w-64 text-[#647068]',
          render: (supplier) => supplier.address ?? '—',
        },
        {
          id: 'status',
          header: 'Trạng thái',
          render: (supplier) => (
            <StatusBadge
              status={
                supplier.status === RECORD_STATUS.ACTIVE
                  ? STATUS_LABEL.ACTIVE
                  : STATUS_LABEL.INACTIVE
              }
            />
          ),
        },
        {
          id: 'actions',
          weight: 1.8,
          header: 'Thao tác',
          truncate: false,
          render: (supplier) => (
            <SupplierActions
              supplier={supplier}
              canCreate={canCreate}
              canUpdate={canUpdate}
              onDetail={onDetail}
              onLink={onLink}
              onEdit={onEdit}
              onDeactivate={onDeactivate}
            />
          ),
        },
      ]}
      renderMobile={(supplier) => (
        <RecordSummary
          title={supplier.name}
          subtitle={supplier.code}
          status={
            <StatusBadge
              status={
                supplier.status === RECORD_STATUS.ACTIVE
                  ? STATUS_LABEL.ACTIVE
                  : STATUS_LABEL.INACTIVE
              }
            />
          }
        >
          <RecordSummaryBody
            fields={[
              { label: 'Người liên hệ', value: supplier.contactName ?? 'Chưa có người liên hệ' },
              {
                label: 'Liên hệ',
                value: supplier.contactPhone ?? supplier.contactEmail ?? 'Chưa có liên hệ',
              },
            ]}
          />
          <div className="border-t border-[#E7EBE8] pt-2">
            <SupplierActions
              supplier={supplier}
              canCreate={canCreate}
              canUpdate={canUpdate}
              onDetail={onDetail}
              onLink={onLink}
              onEdit={onEdit}
              onDeactivate={onDeactivate}
            />
          </div>
        </RecordSummary>
      )}
    />
  );
}
