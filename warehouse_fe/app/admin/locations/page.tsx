import { LocationsPage } from '@/features/locations/components/locations-page';
import { Suspense } from 'react';

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Đang tải vị trí…</p>}>
      <LocationsPage />
    </Suspense>
  );
}
