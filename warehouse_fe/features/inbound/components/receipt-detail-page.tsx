'use client';
import { ReceiptPutawayAction } from './receipt-putaway-action';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { PageHeading } from '@/components/common/page-header';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ROUTES } from '@/constants';
import { ReceiptDetailContent } from '@/features/inbound/components/receipt-detail-content';
import { useReceiptDetail } from '@/features/inbound/hooks/use-receipt-detail';
import { ArrowLeft, RotateCw } from 'lucide-react';
import Link from 'next/link';

export function ReceiptDetailPage({
  receiptId,
  initialWarehouseId,
}: {
  receiptId: number;
  initialWarehouseId: number;
}) {
  const state = useReceiptDetail({
    receiptId,
    initialWarehouseId,
  });
  const { allowed, warehouseId, receipt, loadingReceipt, error, reload } = state;

  return (
    <main>
      <Link href={ROUTES.INBOUND} className={buttonStyles('link', 'mb-4')}>
        <ArrowLeft className="size-4" aria-hidden="true" /> Về danh sách phiếu nhận hàng
      </Link>
      <PageHeading
        eyebrow="Nhận hàng"
        title={receipt ? `Phiếu ${receipt.receiptNo}` : 'Chi tiết phiếu tiếp nhận hàng'}
        description="Thông tin chứng từ và từng dòng hàng đã lưu trong hệ thống."
        action={
          allowed && warehouseId && Number.isSafeInteger(receiptId) && receiptId > 0 ? (
            <Button
              variant="outline"
              type="button"
              disabled={loadingReceipt}
              onClick={() => void reload()}
              className="shrink-0 bg-white text-[#21744F]"
            >
              <RotateCw className="size-4" aria-hidden="true" /> Tải lại
            </Button>
          ) : undefined
        }
      />
      {!allowed ? (
        <Card role="alert" as="p" className="p-5 text-sm">
          Bạn chưa có quyền xem phiếu nhận hàng.
        </Card>
      ) : !Number.isSafeInteger(receiptId) || receiptId <= 0 ? (
        <Card role="alert" as="p" className="p-5 text-sm">
          Mã phiếu không hợp lệ.
        </Card>
      ) : (
        <div className="space-y-3">
          {error && <WorkflowFeedback error={error} />}
          {loadingReceipt ? (
            <Card role="status" as="p" className="p-6 text-sm text-[#77827B]">
              Đang tải chi tiết phiếu…
            </Card>
          ) : !warehouseId && !error ? (
            <Card as="p" className="p-6 text-sm text-[#77827B]">
              Chọn kho ở header để xem chi tiết phiếu.
            </Card>
          ) : receipt ? (
            <>
              <ReceiptPutawayAction state={state} />
              <ReceiptDetailContent receipt={receipt} />
            </>
          ) : null}
        </div>
      )}
    </main>
  );
}
