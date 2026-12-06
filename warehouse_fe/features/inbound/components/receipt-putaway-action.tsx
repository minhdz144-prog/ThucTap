'use client';
import { WORKFLOW_KIND } from '@/constants';
import { Button } from '@/components/ui/button';
import { MovementDocumentEditor } from '@/features/warehouse-workflows/components/movement-document-editor';
import type { useReceiptDetail } from '../hooks/use-receipt-detail';

export function ReceiptPutawayAction({ state }: { state: ReturnType<typeof useReceiptDetail> }) {
  const f = state.putaway;
  if (!f.allowed) return null;
  return (
    <>
      <Button variant="outline" className="min-h-11" onClick={f.show}>
        Tạo lệnh cất kệ
      </Button>
      {f.open && (
        <MovementDocumentEditor
          kind={WORKFLOW_KIND.PUTAWAY}
          warehouseId={f.warehouseId}
          receiptId={f.receiptId}
          onClose={f.close}
          onSaved={f.saved}
        />
      )}
    </>
  );
}
