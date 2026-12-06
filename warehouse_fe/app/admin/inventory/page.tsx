import { InventoryPage } from '@/features/inventory/components/inventory-page';
import { Suspense } from 'react';

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Đang tải tồn kho…</p>}>
      <InventoryPage />
    </Suspense>
  );
}
