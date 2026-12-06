'use client';
import { useOutboundSchedule } from '../hooks/use-outbound-schedule';
import type { OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { DateTimeInput } from '@/components/ui/datetime-input';
import { FormField } from '@/components/ui/form-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
export function OutboundSchedulePanel({
  order,
  actions,
}: {
  order: OutboundOrder;
  actions: ReturnType<typeof useOutboundAction>;
}) {
  const { delivery, setDelivery, due, setDue, editable, save, bounds } = useOutboundSchedule({
    order,
    actions,
  });

  return (
    <Card as="section" className="space-y-2 p-3" aria-label="Lịch giao và hạn soạn">
      <h3 className="text-sm font-semibold">
        Lịch giao & hạn soạn{' '}
        {order.pickingOverdue && <span className="text-rose-700">· Quá hạn soạn</span>}
      </h3>
      {editable ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <FormField label="Giao dự kiến">
            <DateTimeInput
              futureOnly
              required
              min={bounds.deliveryMinimum}
              aria-label="Cập nhật ngày giao"
              value={delivery}
              onValueChange={setDelivery}
              disabled={actions.busy}
            />
          </FormField>
          <FormField label="Hoàn tất soạn trước">
            <DateTimeInput
              futureOnly
              max={bounds.pickingMaximum}
              aria-label="Cập nhật hạn soạn"
              value={due}
              onValueChange={setDue}
              disabled={actions.busy || bounds.pickingDisabled}
            />
          </FormField>
          <p className="text-xs text-muted-foreground">
            Chỉ đổi trước khi soạn. Hệ thống kiểm tra lại HSD các lô đã phân bổ; phân công cần được
            duyệt lại.
          </p>
          <Button type="submit" variant="outline" disabled={actions.busy}>
            Lưu lịch
          </Button>
        </form>
      ) : (
        <p className="text-xs">
          Giao:{' '}
          {order.deliveryDate ? new Date(order.deliveryDate).toLocaleString('vi-VN') : 'Chưa có'} ·
          Hạn soạn:{' '}
          {order.pickingDueAt
            ? new Date(order.pickingDueAt).toLocaleString('vi-VN')
            : 'Chưa cấu hình'}
        </p>
      )}
    </Card>
  );
}
