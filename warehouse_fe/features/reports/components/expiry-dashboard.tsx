'use client';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { Button } from '@/components/ui/button';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useExpirySummary } from '../hooks/use-expiry-summary';
import { ExpirySummary } from './expiry-summary';
export function ExpiryDashboard() {
  const { can, workingWarehouse } = useWmsSession();
  const r = useExpirySummary();
  if (!can(PERMISSION.REPORT.READ)) return null;
  if (!workingWarehouse.id)
    return <p className="mb-4 text-sm">Chọn một kho để xem cảnh báo hạn dùng.</p>;
  return (
    <section aria-label="Cảnh báo hạn dùng" className="mb-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Cảnh báo hạn dùng · {workingWarehouse.name}</h2>
        <Button variant="outline" disabled={r.loading} onClick={() => void r.reload()}>
          Làm mới cảnh báo
        </Button>
      </div>
      <WorkflowFeedback error={r.error} loading={r.loading} onRetry={() => void r.reload()} />
      <ExpirySummary summary={r.data?.summary} />
    </section>
  );
}
