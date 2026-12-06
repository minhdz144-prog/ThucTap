import { WmsShell } from '@/components/layouts/wms-shell';
import type { ReactNode } from 'react';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <WmsShell>{children}</WmsShell>;
}
