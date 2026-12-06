'use client';
import { RecordSummary, RecordSummaryBody } from '@/components/common/record-summary';
import { RecordCode } from '@/components/common/record-code';
import { WarehouseBadge } from '@/components/common/warehouse-badge';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import {
  LOCALE,
  INBOUND_STATUS_FILTERS,
  STATUS_LABEL,
  RECEIPT_STATUS,
  PERMISSION,
  RECEIPT_ACTION,
  ROUTES,
} from '@/constants';

import { buttonStyles, IconButton } from '@/components/ui/button';
import { PageHeading } from '@/components/common/page-header';
import { FilterBar } from '@/components/common/filter-bar';
import { StatCards } from '@/components/common/stat-card';
import { DataTable } from '@/components/ui/data-table';
import type { Receipt } from '@/features/inbound/types/inbound.types';

import { StatusBadge } from '@/components/common/status-badge';
import { CreateInboundButton } from '@/features/inbound/components/create-inbound-dialog';
import { CheckCircle2, FileSpreadsheet, Loader2, XCircle } from 'lucide-react';
import { useReceiptActions } from '@/features/inbound/hooks/use-receipt-actions';
import { receiptStatusLabel } from '@/features/inbound/utils/receipt-actions';
import { ReceiptDetailButton } from '@/features/inbound/components/receipt-detail-button';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Card } from '@/components/ui/card';
import { useInboundPage } from '@/features/inbound/hooks/use-inbound-page';

export function InboundPage() {
  const router = useRouter();
  const {
    can,
    suppliers,
    warehouseId,
    clearFilters,
    query,
    setQuery,
    statusFilter,
    setStatusFilter,
    page,
    setPage,
    pageSize,
    setPageSize,
    loading,
    listLoading,
    error,
    allowed,
    loadReceipts,
    total,
    confirmed,
    visible,
    drafts,
  } = useInboundPage();
  const { action, confirmReceipt, cancelReceipt } = useReceiptActions(loadReceipts);

  const renderActions = (receipt: Receipt) => (
    <div className="flex items-center gap-1">
      <ReceiptDetailButton receipt={receipt} />
      {receipt.status === RECEIPT_STATUS.DRAFT && can(PERMISSION.INBOUND.RECEIVE) && (
        <IconButton
          tone="success"
          aria-label={`Xác nhận nhập kho phiếu ${receipt.receiptNo}`}
          title={
            action?.id === receipt.id && action.kind === RECEIPT_ACTION.CONFIRM
              ? 'Đang xác nhận…'
              : 'Xác nhận nhập kho'
          }
          aria-busy={action?.id === receipt.id && action.kind === RECEIPT_ACTION.CONFIRM}
          disabled={action !== null}
          onClick={() => void confirmReceipt(receipt)}
        >
          {action?.id === receipt.id && action.kind === RECEIPT_ACTION.CONFIRM ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <CheckCircle2 aria-hidden="true" className="size-4" />
          )}
        </IconButton>
      )}
      {receipt.status === RECEIPT_STATUS.DRAFT && can(PERMISSION.INBOUND.CREATE) && (
        <IconButton
          tone="danger"
          aria-label={`Hủy phiếu ${receipt.receiptNo}`}
          title={
            action?.id === receipt.id && action.kind === RECEIPT_ACTION.CANCEL
              ? 'Đang hủy…'
              : 'Hủy phiếu'
          }
          aria-busy={action?.id === receipt.id && action.kind === RECEIPT_ACTION.CANCEL}
          disabled={action !== null}
          onClick={() => void cancelReceipt(receipt)}
        >
          {action?.id === receipt.id && action.kind === RECEIPT_ACTION.CANCEL ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <XCircle aria-hidden="true" className="size-4" />
          )}
        </IconButton>
      )}
    </div>
  );

  return (
    <main>
      <PageHeading
        eyebrow="Nhập nông sản"
        title="Phiếu nhập kho"
        description="Tạo phiếu nhận hàng nhiều dòng và theo dõi các phiếu đã lưu theo kho."
        action={
          <CreateInboundButton
            className="w-full sm:w-auto"
            suppliers={suppliers}
            warehouseId={warehouseId}
            onCreated={(receipt) =>
              router.push(ROUTES.INBOUND_RECEIPT(receipt.id, receipt.warehouse.id))
            }
          />
        }
      />
      {can(PERMISSION.STOCK.ADJUST) && (
        <Link
          href={ROUTES.OPENING_STOCK}
          className={buttonStyles('outline', 'mb-3 bg-white text-[#21744F]')}
        >
          <FileSpreadsheet className="size-4" /> Import tồn đầu kỳ từ Excel
        </Link>
      )}
      {!allowed ? (
        <Card role="alert" as="p" className="p-5 text-sm">
          Bạn chưa có quyền xem và tạo phiếu nhập kho.
        </Card>
      ) : (
        <>
          <StatCards
            items={[
              { label: 'Phiếu theo bộ lọc', value: String(total) },
              { label: STATUS_LABEL.DRAFT, value: String(drafts) },
              {
                label: 'Đã xác nhận',
                value: String(confirmed),
              },
            ]}
          />
          <FilterBar
            query={query}
            onClear={clearFilters}
            onQueryChange={(value) => {
              setQuery(value);
            }}
            placeholder="Tìm phiếu, NCC hoặc SKU"
            resultCount={total}
            selects={[
              {
                label: 'Trạng thái',
                options: INBOUND_STATUS_FILTERS.map((filter) => ({
                  value: filter.value,
                  label: filter.label,
                })),
                value: statusFilter,
                onChange: (value) => {
                  setStatusFilter(value);
                },
              },
            ]}
          />
          {error && <WorkflowFeedback error={error} />}

          <DataTable
            detailsProvided
            title="Danh sách phiếu tiếp nhận"
            onRefresh={() => void loadReceipts()}
            refreshDisabled={!warehouseId}
            items={visible}
            getKey={(receipt) => receipt.id}
            loading={loading || listLoading}
            loadingText="Đang tải phiếu nhập…"
            emptyText={
              error
                ? 'Không thể tải danh sách phiếu nhập. Vui lòng tải lại.'
                : warehouseId
                  ? 'Chưa có phiếu nhập phù hợp trong kho này.'
                  : 'Chọn một kho để xem phiếu nhập.'
            }
            columns={[
              {
                id: 'receipt',
                header: 'Mã phiếu',
                render: (receipt) => receipt.receiptNo,
                className: 'font-mono font-semibold',
              },
              {
                id: 'supplier',
                header: 'Nhà cung cấp',
                render: (receipt) => receipt.supplier.name,
              },
              { id: 'warehouse', header: 'Kho nhận', render: (receipt) => receipt.warehouse.name },
              {
                id: 'items',
                detailOnly: true,
                header: 'Dòng hàng',
                render: (receipt) => receipt.items.length,
              },
              {
                id: 'status',
                header: 'Trạng thái',
                render: (receipt) => <StatusBadge status={receiptStatusLabel(receipt.status)} />,
              },
              {
                id: 'created',
                detailOnly: true,
                header: 'Ngày tạo',
                render: (receipt) => new Date(receipt.createdAt).toLocaleString(LOCALE.VI),
              },
              { id: 'actions', header: 'Thao tác', truncate: false, render: renderActions },
            ]}
            renderMobile={(receipt) => (
              <RecordSummary
                title={<RecordCode value={receipt.receiptNo} />}
                subtitle={receipt.supplier.name}
                badges={<WarehouseBadge name={receipt.warehouse.name} />}
                status={<StatusBadge status={receiptStatusLabel(receipt.status)} />}
                actions={renderActions(receipt)}
              >
                <RecordSummaryBody
                  fields={[
                    { label: 'Dòng hàng', value: receipt.items.length },
                    {
                      label: 'Tạo lúc',
                      value: new Date(receipt.createdAt).toLocaleString(LOCALE.VI),
                    },
                  ]}
                />
              </RecordSummary>
            )}
            pagination={{
              total,
              page,
              pageSize,
              onPageChange: setPage,
              onPageSizeChange: (size) => {
                setPageSize(size);
              },
            }}
          />
        </>
      )}
    </main>
  );
}
