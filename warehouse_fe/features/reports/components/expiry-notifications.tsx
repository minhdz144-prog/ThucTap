'use client';
import { Card } from '@/components/ui/card';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { ROUTES } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { IconButton } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useExpirySummary } from '../hooks/use-expiry-summary';
export function ExpiryNotifications({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
}) {
  const { workingWarehouse } = useWmsSession();
  const r = useExpirySummary(open);
  const s = r.data?.summary;
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <IconButton tone="neutral" aria-label="Thông báo" className="relative size-10">
          <Bell className="size-5" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-3">
        <p className="mb-2 text-sm font-semibold">Cảnh báo hạn dùng</p>
        {!workingWarehouse.id ? (
          <p className="text-sm">Chọn kho để xem cảnh báo.</p>
        ) : (
          <>
            <WorkflowFeedback loading={r.loading} error={r.error} onRetry={() => void r.reload()} />
            {s && (
              <Card className="space-y-2 bg-[#FFF7EA] p-3 text-sm">
                <p className="font-semibold">{workingWarehouse.name}</p>
                <Link
                  className="block underline"
                  onClick={() => onOpenChange(false)}
                  href={`${ROUTES.REPORTS}?expiryRisk=EXPIRING_3_DAYS`}
                >
                  {s.expiring3DaysCount} lô hết hạn trong 0–3 ngày
                </Link>
                <Link
                  className="block underline"
                  onClick={() => onOpenChange(false)}
                  href={`${ROUTES.REPORTS}?expiryRisk=EXPIRING_7_DAYS`}
                >
                  {s.expiring7DaysCount} lô hết hạn trong 4–7 ngày
                </Link>
                <Link
                  className="block underline"
                  onClick={() => onOpenChange(false)}
                  href={`${ROUTES.REPORTS}?expiryRisk=EXPIRED`}
                >
                  {s.expiredCount} lô đã hết hạn
                </Link>
              </Card>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
