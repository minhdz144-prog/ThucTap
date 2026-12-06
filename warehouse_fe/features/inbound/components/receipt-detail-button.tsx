'use client';

import { useState } from 'react';
import { IconButton } from '@/components/ui/button';
import { ReceiptDetailDialog } from '@/features/inbound/components/receipt-detail-dialog';
import type { Receipt } from '@/features/inbound/types/inbound.types';
import { Eye } from 'lucide-react';

export function ReceiptDetailButton({ receipt }: { receipt: Receipt }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <IconButton
        aria-label={`Xem chi tiết phiếu ${receipt.receiptNo}`}
        title="Xem chi tiết"
        onClick={() => setOpen(true)}
      >
        <Eye aria-hidden="true" className="size-4" />
      </IconButton>
      {open && (
        <ReceiptDetailDialog
          receiptId={receipt.id}
          initialWarehouseId={receipt.warehouse.id}
          receiptNo={receipt.receiptNo}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
