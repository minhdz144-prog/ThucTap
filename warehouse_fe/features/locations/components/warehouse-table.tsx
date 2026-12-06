'use client';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';

import {
  PERMISSION,
  RECORD_STATUS,
  STATUS_LABEL,
  DEFAULT_PAGINATION,
  WAREHOUSE_EDITOR_KIND,
} from '@/constants';
import { IconButton } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/common/status-badge';
import { FilterBar } from '@/components/common/filter-bar';
import type { Warehouse } from '@/features/locations/types/warehouse-location.types';
import type { useWarehouseLocationPage } from '@/features/locations/hooks/use-warehouse-location-page';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';

export function WarehouseTable({ state }: { state: ReturnType<typeof useWarehouseLocationPage> }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const filtered = state.warehouses.filter((item) =>
    `${item.code} ${item.name} ${item.address ?? ''}`
      .toLocaleLowerCase('vi')
      .includes(query.toLocaleLowerCase('vi'))
  );
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const status = (item: Warehouse) => (
    <StatusBadge
      status={item.status === RECORD_STATUS.ACTIVE ? STATUS_LABEL.ACTIVE : STATUS_LABEL.INACTIVE}
    />
  );
  const actions = (item: Warehouse) => (
    <div className="flex items-center gap-1">
      {state.canViewWarehouse && (
        <IconButton
          aria-label={`Xem kho ${item.name}`}
          title="Xem kho"
          onClick={() => void state.openDetails(item, 'view')}
        >
          <Eye aria-hidden="true" className="size-4" />
        </IconButton>
      )}
      {state.can(PERMISSION.WAREHOUSE.UPDATE) && (
        <IconButton
          aria-label={`Sửa kho ${item.name}`}
          title="Sửa kho"
          onClick={() => void state.openDetails(item, 'edit')}
        >
          <Pencil aria-hidden="true" className="size-4" />
        </IconButton>
      )}
      {state.can(PERMISSION.WAREHOUSE.DELETE) && (
        <IconButton
          tone="danger"
          aria-label={`Xóa kho ${item.name}`}
          title="Xóa kho"
          onClick={() => state.setDeletion({ kind: WAREHOUSE_EDITOR_KIND.WAREHOUSE, item })}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </div>
  );
  return (
    <>
      <FilterBar
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          setPage(1);
        }}
        placeholder="Tìm mã, tên kho hoặc địa chỉ…"
        resultCount={filtered.length}
      />
      <DataTable
        items={filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)}
        loading={state.loading}
        getKey={(item) => item.id}
        title="Danh sách kho"
        onRefresh={() => void state.loadWarehouses()}
        emptyText="Không có kho phù hợp."
        pagination={{
          total: filtered.length,
          page: currentPage,
          pageSize,
          onPageChange: setPage,
          onPageSizeChange: (value) => {
            setPageSize(value);
            setPage(1);
          },
        }}
        columns={[
          {
            id: 'code',
            header: 'Mã kho',
            render: (item) => item.code,
            className: 'font-mono font-semibold',
          },
          { id: 'name', weight: 1.5, header: 'Tên kho', render: (item) => item.name },
          { id: 'address', weight: 2, header: 'Địa chỉ', render: (item) => item.address || '—' },
          { id: 'status', header: 'Trạng thái', render: status },
          { id: 'actions', weight: 1.3, header: 'Thao tác', render: actions, truncate: false },
        ]}
        renderMobile={(item) => (
          <RecordSummary title={item.name} subtitle={item.code} status={status(item)}>
            <RecordSummaryBody
              fields={[{ label: 'Địa chỉ', value: item.address || 'Chưa có địa chỉ' }]}
            />
            <div className="border-t border-[#E7EBE8] pt-2">{actions(item)}</div>
          </RecordSummary>
        )}
      />
    </>
  );
}
