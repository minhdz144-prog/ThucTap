'use client';
import { useReturnDetail } from '../hooks/use-return-detail';
import { Card } from '@/components/ui/card';
import { PERMISSION } from '@/constants';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { DataTable } from '@/components/ui/data-table';
import { RETURN_DISPOSITIONS, RETURN_STATUS_LABELS } from '../return.constants';
import { pendingQcQuantity } from '../utils/return.utils';
import { ReturnActionForm } from './return-action-form';
const EVENTS: Record<string, string> = {
  RETURN_IN: 'Nhận hàng trả',
  RETURN_QC_OUT: 'Lấy hàng kiểm tra',
  RETURN_QC_IN: 'Nhập sau QC',
  RETURN_DESTROY_OUT: 'Hủy hàng lỗi',
  RETURN_REVERSE_OUT: 'Đảo phiếu trả',
};
export function ReturnDetailDialog({
  warehouseId,
  returnNo,
  onClose,
  onSaved,
}: {
  warehouseId: number;
  returnNo: string;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { can, kind, setKind, r, receipt } = useReturnDetail({ warehouseId, returnNo });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] max-w-4xl overflow-y-auto bg-white">
        <DialogTitle>Phiếu trả {returnNo}</DialogTitle>
        <DialogDescription>
          Biên bản tiếp nhận và các lần xử lý hàng trả trong kho đang chọn.
        </DialogDescription>
        <WorkflowFeedback error={r.error} loading={r.loading} onRetry={() => void r.reload()} />
        {receipt && (
          <>
            <Card className="grid gap-2 bg-[#F2F6F4] p-4 text-sm sm:grid-cols-2">
              <p>
                Đơn xuất: <strong>{receipt.originalOrderNo ?? 'Chưa liên kết'}</strong>
              </p>
              <p>{RETURN_STATUS_LABELS[receipt.status]}</p>
              <p>Người nhận: {receipt.createdBy.username}</p>
              <p>{new Date(receipt.receivedAt).toLocaleString('vi-VN')}</p>
              <p className="whitespace-pre-wrap sm:col-span-2">
                Lý do: {receipt.returnReason ?? '—'}
              </p>
              <p className="whitespace-pre-wrap sm:col-span-2">Biên bản: {receipt.note ?? '—'}</p>
            </Card>
            {receipt.legacyUnlinked && (
              <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">
                Phiếu cũ chưa liên kết dòng đơn xuất. Cần đối soát; chưa thể QC, hủy hoặc đảo phiếu.
              </p>
            )}
            <DataTable
              items={receipt.items}
              getKey={(i) => i.receiptEntryId}
              columns={[
                {
                  id: 'sku',
                  header: 'SKU / Lô',
                  render: (i) => `${i.skuCode} · ${i.lotNo ?? 'Không lô'}`,
                },
                { id: 'quantity', header: 'Đã nhận', render: (i) => i.quantityExact },
                {
                  id: 'disposition',
                  header: 'Tiếp nhận ban đầu / Ô kệ',
                  render: (i) => (
                    <>
                      {i.disposition ? RETURN_DISPOSITIONS[i.disposition] : 'Chưa xác định'}
                      <p>{i.targetLocationCode}</p>
                    </>
                  ),
                },
                {
                  id: 'pending',
                  header: 'Chờ QC',
                  render: (i) => pendingQcQuantity(receipt, i.receiptEntryId),
                },
                { id: 'destroyed', header: 'Đã hủy', render: (i) => i.destroyedQuantity },
              ]}
              renderMobile={(i) => (
                <div className="space-y-1">
                  <strong>
                    {i.skuCode} · {i.lotNo ?? 'Không lô'}
                  </strong>
                  <p>
                    Nhận {i.quantityExact} · Chờ QC {pendingQcQuantity(receipt, i.receiptEntryId)}
                  </p>
                  <p>
                    Phân loại ban đầu:{' '}
                    {i.disposition ? RETURN_DISPOSITIONS[i.disposition] : 'Chưa phân loại'} ·{' '}
                    {i.targetLocationCode}
                  </p>
                  <p>Đã hủy {i.destroyedQuantity}</p>
                </div>
              )}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void r.reload()} disabled={r.loading}>
                Làm mới phiếu
              </Button>
              {!receipt.legacyUnlinked && can(PERMISSION.OUTBOUND.RETURN) && (
                <>
                  <Button variant="outline" onClick={() => setKind('qc')}>
                    Phân loại QC
                  </Button>
                  <Button variant="outline" onClick={() => setKind('destroy')}>
                    Hủy hàng lỗi
                  </Button>
                  <Button variant="outline" onClick={() => setKind('reverse')}>
                    Đảo phiếu trả
                  </Button>
                </>
              )}
            </div>
            {/* Keep action forms mounted so switching tabs cannot discard a pending request. */}
            {(['qc', 'destroy', 'reverse'] as const).map((action) => (
              <div key={action} hidden={kind !== action}>
                <ReturnActionForm
                  receipt={receipt}
                  kind={action}
                  onSaved={async () => {
                    await r.reload();
                    await onSaved();
                    setKind(null);
                  }}
                />
              </div>
            ))}
            <h3 className="font-semibold">Lịch sử kiểm tra và xử lý</h3>
            <DataTable
              items={receipt.inspectionEvents}
              getKey={(e) => e.ledgerId}
              emptyText="Chưa có lần xử lý."
              columns={[
                {
                  id: 'event',
                  header: 'Thao tác',
                  render: (e) => EVENTS[e.movementType] ?? e.movementType,
                },
                { id: 'quantity', header: 'Biến động', render: (e) => e.quantity },
                { id: 'location', header: 'Vị trí', render: (e) => e.locationId },
                {
                  id: 'note',
                  header: 'Biên bản / Lý do',
                  render: (e) => e.metadata?.reason || e.metadata?.note || e.legacyNote || '—',
                },
                {
                  id: 'audit',
                  header: 'Thực hiện',
                  render: (e) => (
                    <>
                      {e.createdBy}
                      <p>{new Date(e.createdAt).toLocaleString('vi-VN')}</p>
                    </>
                  ),
                },
              ]}
              renderMobile={(e) => (
                <div className="space-y-1">
                  <strong>{EVENTS[e.movementType] ?? e.movementType}</strong>
                  <p>
                    {e.quantity} · Vị trí {e.locationId}
                  </p>
                  <p className="whitespace-pre-wrap">
                    {e.metadata?.reason || e.metadata?.note || e.legacyNote || '—'}
                  </p>
                  <p>
                    {new Date(e.createdAt).toLocaleString('vi-VN')} · {e.createdBy}
                  </p>
                </div>
              )}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
