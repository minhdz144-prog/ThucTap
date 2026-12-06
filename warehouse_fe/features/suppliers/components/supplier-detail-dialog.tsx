'use client';
import { Card } from '@/components/ui/card';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Supplier } from '@/features/suppliers/types/supplier.types';

export function SupplierDetailDialog({
  supplier,
  loading,
  onOpenChange,
}: {
  supplier: Supplier | null;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const rows = supplier
    ? [
        ['Mã nhà cung cấp', supplier.code],
        ['Tên nhà cung cấp', supplier.name],
        ['Mã số thuế', supplier.taxCode ?? '—'],
        ['Người liên hệ', supplier.contactName ?? '—'],
        ['Email', supplier.contactEmail ?? '—'],
        ['Số điện thoại', supplier.contactPhone ?? '—'],
        ['Địa chỉ', supplier.address ?? '—'],
      ]
    : [];
  return (
    <Dialog open={Boolean(supplier)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white sm:rounded-xl">
        <DialogHeader>
          <DialogTitle>Chi tiết nhà cung cấp</DialogTitle>
        </DialogHeader>
        {loading ? (
          <p className="py-8 text-center text-sm text-[#77827B]">Đang tải chi tiết…</p>
        ) : (
          <Card className="divide-y divide-[#E7EBE8]">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[140px_1fr] gap-3 px-3 py-2.5 text-sm">
                <span className="text-[#77827B]">{label}</span>
                <span className="font-medium text-[#354239]">{value}</span>
              </div>
            ))}
          </Card>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
