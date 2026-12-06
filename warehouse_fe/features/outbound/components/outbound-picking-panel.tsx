'use client';
import { LocationSelectField } from '@/components/common/location-select-field';
import { Card } from '@/components/ui/card';

import { PICK_TASK_STATUS, STATUS_LABEL, ORDER_STATUS, PERMISSION } from '@/constants';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/fields';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import type { OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { useOutboundPicking } from '../hooks/use-outbound-picking';
import type { AssignmentDetails } from '@/features/operations/types/assignment.types';
import {
  formatQuantity as qty,
  pickRemaining,
  pickingDocumentCode,
  stagingId,
} from '../utils/outbound.utils';
export function OutboundPickingPanel({
  order,
  actions,
  staging,
  approval,
}: {
  order: OutboundOrder;
  actions: ReturnType<typeof useOutboundAction>;
  staging: WarehouseLocation[];
  approval: { data?: AssignmentDetails; loading: boolean };
}) {
  const {
    can,
    location,
    setLocation,
    values,
    setValues,
    retry,
    rows,
    active,
    approvedForMe,
    confirm,
    createTask,
    start,
  } = useOutboundPicking(order, staging, actions, approval);
  return (
    <Card as="section" className="space-y-3 p-4">
      <h3 className="font-semibold">Tiến độ soạn hàng</h3>
      {!approvedForMe &&
        (order.status === ORDER_STATUS.RESERVED || order.status === ORDER_STATUS.PICKING) && (
          <p role="status" className="rounded-md bg-blue-50 p-2 text-sm text-blue-800">
            {approval.loading
              ? 'Đang kiểm tra quyền lấy hàng…'
              : 'Chỉ nhân viên được phân công và được duyệt mới được bắt đầu/xác nhận lấy hàng. Xem phần phân công phía trên.'}
          </p>
        )}
      <p className="text-sm">
        Đã soạn {qty(order.progress.pickedQuantity)} / {qty(order.progress.requiredQuantity)} ·{' '}
        {qty(order.progress.pickingPercent)}%
      </p>
      <progress
        aria-label="Tiến độ soạn hàng"
        className="h-2 w-full"
        value={order.progress.pickingPercent}
        max={100}
      />
      {order.pickTask && (
        <p className="text-sm break-words">
          Lệnh soạn hàng: {pickingDocumentCode(order.pickTask)} ·{' '}
          {order.pickTask.status === PICK_TASK_STATUS.COMPLETED
            ? STATUS_LABEL.COMPLETED
            : order.pickTask.status === PICK_TASK_STATUS.IN_PROGRESS
              ? 'Đang thực hiện'
              : order.pickTask.status === PICK_TASK_STATUS.CANCELLED
                ? 'Đã hủy'
                : 'Chờ thực hiện'}
        </p>
      )}
      {order.status === ORDER_STATUS.RESERVED &&
        (!order.pickTask || order.pickTask.status === PICK_TASK_STATUS.CANCELLED) &&
        can(PERMISSION.OUTBOUND.PICK) && (
          <Button
            disabled={actions.busy || order.items.some((i) => i.shortageQuantity > 0)}
            data-outbound-next-action="true"
            onClick={() => void createTask()}
          >
            Tạo phiếu soạn
          </Button>
        )}
      {order.pickTask?.status === PICK_TASK_STATUS.REQUESTED && can(PERMISSION.OUTBOUND.PICK) && (
        <Button
          disabled={actions.busy || !approvedForMe}
          data-outbound-next-action="true"
          onClick={() => void start()}
        >
          Bắt đầu soạn hàng
        </Button>
      )}
      {active && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
        >
          <fieldset disabled={actions.busy || retry} className="space-y-3">
            <LocationSelectField
              label="Ô tập kết STAGING"
              value={location}
              onValueChange={setLocation}
              required
              options={staging
                .filter((l) => !stagingId(order) || l.id === stagingId(order))
                .map((l) => ({ value: String(l.id), label: l.fullPath || l.code }))}
            />
            {rows
              .filter((a) => pickRemaining(a) > 0)
              .map((a) => (
                <Card key={a.id} className="grid gap-2 bg-muted/40 p-3 sm:grid-cols-2">
                  <div className="text-sm">
                    <strong>{a.line.sku.skuCode}</strong>
                    <p>
                      {a.inventory.location.fullPath || a.inventory.location.code} ·{' '}
                      {a.inventory.lot?.lotNo ?? 'Không có lô'}
                    </p>
                    <p>Cần soạn thêm {qty(pickRemaining(a))}</p>
                  </div>
                  <TextField
                    label={`Số lượng soạn · ${a.line.sku.skuCode} · ${a.inventory.location.code}`}
                    type="number"
                    min="0.0001"
                    step="0.0001"
                    max={pickRemaining(a)}
                    value={values[a.id] ?? ''}
                    onValueChange={(v) => setValues((prev) => ({ ...prev, [a.id]: v }))}
                  />
                </Card>
              ))}
          </fieldset>
          {retry && (
            <p role="alert" className="text-sm text-amber-800">
              Chưa xác định được kết quả. Gửi lại sẽ dùng cùng mã xác nhận và số lượng; hoặc tải lại
              đơn để kiểm tra.
            </p>
          )}
          <Button
            type="submit"
            data-outbound-next-action="true"
            disabled={actions.busy || (!retry && !staging.some((l) => String(l.id) === location))}
          >
            {retry ? 'Gửi lại xác nhận soạn' : 'Xác nhận số lượng đã soạn'}
          </Button>
        </form>
      )}
    </Card>
  );
}
