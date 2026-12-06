'use client';
import { ReceiptPutawayAction } from './receipt-putaway-action';
import { RECEIPT_STATUS } from '@/constants';
import { OperationAssignmentPanel } from '@/features/operations/components/operation-assignment-panel';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ReceiptDetailContent } from '@/features/inbound/components/receipt-detail-content';
import { useReceiptDetail } from '@/features/inbound/hooks/use-receipt-detail';
import { RotateCw } from 'lucide-react';

export function ReceiptDetailDialog({
  receiptId,
  initialWarehouseId,
  receiptNo,
  onClose,
}: {
  receiptId: number;
  initialWarehouseId: number;
  receiptNo: string;
  onClose: () => void;
}) {
  const state = useReceiptDetail({
    receiptId,
    initialWarehouseId,
  });
  const { allowed, warehouseId, receipt, loadingReceipt, error, reload } = state;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] max-w-5xl overflow-y-auto bg-white">
        <DialogTitle>{receipt ? `Phiếu ${receipt.receiptNo}` : `Phiếu ${receiptNo}`}</DialogTitle>
        <DialogDescription>
          Thông tin chứng từ và từng dòng hàng đã lưu trong hệ thống.
        </DialogDescription>
        <div className="flex justify-end">
          <Button
            variant="outline"
            type="button"
            disabled={loadingReceipt || !allowed || !warehouseId}
            onClick={() => void reload()}
            className="bg-white text-[#21744F]"
          >
            <RotateCw
              className={loadingReceipt ? 'size-4 animate-spin' : 'size-4'}
              aria-hidden="true"
            />
            Tải lại
          </Button>
        </div>
        {error && <WorkflowFeedback error={error} onRetry={() => void reload()} />}
        {!allowed ? (
          <Card role="alert" as="p" className="p-5 text-sm">
            Bạn chưa có quyền xem phiếu nhận hàng.
          </Card>
        ) : loadingReceipt ? (
          <Card role="status" as="p" className="p-5 text-sm text-[#77827B]">
            Đang tải chi tiết phiếu…
          </Card>
        ) : !warehouseId && !error ? (
          <Card as="p" className="p-5 text-sm text-[#77827B]">
            Chọn kho ở header để xem chi tiết phiếu.
          </Card>
        ) : receipt ? (
          <>
            <OperationAssignmentPanel
              type="INBOUND"
              id={receipt.id}
              warehouseId={Number(receipt.warehouse.id)}
              completed={receipt.status !== RECEIPT_STATUS.DRAFT}
            />{' '}
            <>
              <ReceiptPutawayAction state={state} />
              <ReceiptDetailContent receipt={receipt} />
            </>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
