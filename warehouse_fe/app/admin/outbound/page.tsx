import { Suspense } from 'react';
import { OutboundPage } from '@/features/outbound/components/outbound-page';

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Đang tải…</p>}>
      <OutboundPage />
    </Suspense>
  );
}
