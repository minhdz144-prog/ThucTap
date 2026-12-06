'use client';
import { useLedgerDetail } from '../hooks/use-ledger-detail';
import { type RefObject, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import { DEFAULT_PAGINATION, PERMISSION } from '@/constants';
import { Button, IconButton } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RecordSummaryBody } from '@/components/common/record-summary';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useWmsSession } from '@/features/auth/context/session-context';
import { reportQuantity as qty } from '@/features/reports/utils/report.utils';
import type { InventoryReportRow } from '@/features/reports/types/report.types';
import { LedgerTable } from './ledger-table';

export function LedgerDetailButton({ row }: { row: InventoryReportRow }) {
  const { can, workingWarehouse } = useWmsSession();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const allowed =
    can(PERMISSION.REPORT.READ) &&
    (!workingWarehouse.id || Number(workingWarehouse.id) === row.warehouseId);
  return (
    <>
      <IconButton
        ref={triggerRef}
        aria-label={`Xem thẻ kho ${row.sku.skuCode} · ${row.lot?.lotNo ?? row.location.code}`}
        title="Xem thẻ kho"
        disabled={!allowed}
        onClick={() => setOpen(true)}
      >
        <Eye aria-hidden="true" className="size-4" />
      </IconButton>
      {open && allowed && (
        <LedgerDetailDialog
          key={`${row.warehouseId}:${row.sku.id}:${row.location.id}:${row.lot?.id}`}
          row={row}
          triggerRef={triggerRef}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function LedgerDetailDialog({
  row,
  onClose,
  triggerRef,
}: {
  row: InventoryReportRow;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}) {
  const { page, setPage, limit, setLimit, allowed, resource } = useLedgerDetail({ row });

  return (
    <Dialog
      open={allowed}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className="max-w-5xl bg-white p-4 sm:p-4"
        onCloseAutoFocus={(event) => {
          if (triggerRef?.current) {
            event.preventDefault();
            triggerRef.current.focus();
          }
        }}
      >
        <DialogHeader className="pr-8">
          <DialogTitle>Thẻ kho · {row.sku.skuCode}</DialogTitle>
          <DialogDescription>
            {row.sku.name} ·{' '}
            {row.lot
              ? 'Lịch sử biến động của lô tại vị trí đã chọn.'
              : 'Lịch sử biến động của SKU tại vị trí đã chọn, gồm các lô nếu có.'}
          </DialogDescription>
        </DialogHeader>
        <RecordSummaryBody
          fields={[
            { label: 'Kho', value: row.warehouseName },
            { label: 'Vị trí', value: row.location.fullPath || row.location.code },
            { label: 'Lô', value: row.lot?.lotNo ?? 'Không theo lô' },
            { label: 'Hạn dùng', value: row.lot?.expiryDate?.slice(0, 10) ?? '—' },
          ]}
          metrics={[
            { label: 'Tổng tồn', value: qty(row.qtyOnHand) },
            { label: 'Giữ chỗ', value: qty(row.qtyReserved) },
            { label: 'Khả dụng', value: qty(row.qtyAvailable), tone: 'success' },
          ]}
        />
        <WorkflowFeedback error={resource.error} onRetry={() => void resource.reload()} />
        <LedgerTable
          entries={resource.data?.entries ?? []}
          loading={resource.loading}
          onRefresh={() => void resource.reload()}
          pagination={{
            total: resource.data?.pagination.total ?? 0,
            page,
            pageSize: limit,
            onPageChange: setPage,
            onPageSizeChange: (size) => {
              setLimit(size);
              setPage(DEFAULT_PAGINATION.PAGE);
            },
          }}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
