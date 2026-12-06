import { StatusBadge } from '@/components/common/status-badge';

export function ExpiryCell({ date, status }: { date: string; status?: string }) {
  return (
    <div className="min-w-24">
      <p className="font-medium text-[#354239]">{date}</p>
      {status && <StatusBadge status={status} className="mt-1" />}
    </div>
  );
}
