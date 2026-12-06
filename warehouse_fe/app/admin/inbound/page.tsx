import { Suspense } from 'react';
import { InboundPage } from '@/features/inbound/components/inbound-page';

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Đang tải…</p>}>
      <InboundPage />
    </Suspense>
  );
}
