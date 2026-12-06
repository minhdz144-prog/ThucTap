'use client';
import type { RefObject } from 'react';
import { useOutboundStockDetails } from '../hooks/use-outbound-stock-details';
import { Card } from '@/components/ui/card';
import { PERMISSION, RECORD_STATUS } from '@/constants';
import { Button, IconButton } from '@/components/ui/button';
import { LockOpen } from 'lucide-react';
import { DataTable } from '@/components/ui/data-table';
import { TextField, SelectField } from '@/components/ui/fields';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import type { OutboundOrder } from '../types/outbound.types';
export function OutboundStockDetails({
  order,
  actions,
  weightRef,
  onBackToPacking,
}: {
  order: OutboundOrder;
  weightRef?: RefObject<HTMLDivElement | null>;
  onBackToPacking?: () => void;
  actions: ReturnType<typeof useOutboundAction>;
}) {
  const {
    can,
    r,
    u,
    f,
    canRelease,
    releaseReservation,
    weightOptions,
    uomOptions,
    weightDisabled,
    hasWeight,
  } = useOutboundStockDetails({
    order,
    actions,
  });

  return (
    <Card as="section" id="outbound-reservations" className="space-y-3 p-4" shadow="subtle">
      <div>
        <h3 className="font-semibold text-[#26332B]">Phân bổ và các khoản giữ hàng</h3>
        <p className="mt-1 text-sm text-[#77827B]">
          Theo dõi lượng hàng đang được giữ tại vị trí nguồn và ô tập kết.
        </p>
      </div>
      <WorkflowFeedback error={r.error} loading={r.loading} onRetry={() => void r.reload()} />
      {r.data && (
        <>
          <p className="text-sm">
            {r.data.allocations.length} phân bổ · {r.data.packages.length} kiện ·{' '}
            {r.data.shortages.filter((l) => l.shortageQuantity > 0).length} dòng thiếu
          </p>
          {r.data.reservations.length === 0 ? (
            <div
              role="status"
              className="rounded-lg border border-dashed border-[#DDE3DF] bg-[#F8FAF9] px-4 py-3 text-sm text-[#647068]"
            >
              Không có dữ liệu phù hợp
            </div>
          ) : (
            <DataTable
              items={r.data.reservations}
              getKey={(i) => i.allocationId}
              columns={[
                { id: 'allocation', header: 'Phân bổ', render: (i) => `#${i.allocationId}` },
                {
                  id: 'source',
                  header: 'Giữ tại nguồn',
                  render: (i) =>
                    i.sourceReservation
                      ? `${i.sourceReservation.quantity} · ${i.sourceReservation.status}`
                      : '—',
                },
                {
                  id: 'staging',
                  header: 'Giữ tại tập kết',
                  render: (i) =>
                    i.stagingReservation
                      ? `${i.stagingReservation.quantity} · ${i.stagingReservation.status}`
                      : '—',
                },
                {
                  id: 'release',
                  header: 'Thao tác',
                  truncate: false,
                  render: (i) =>
                    i.sourceReservation?.status === RECORD_STATUS.ACTIVE &&
                    canRelease &&
                    can(PERMISSION.OUTBOUND.RELEASE) ? (
                      <IconButton
                        tone="danger"
                        aria-label={`Giải phóng khoản giữ #${i.sourceReservation.id}`}
                        title="Giải phóng khoản giữ"
                        disabled={actions.busy}
                        onClick={() => void releaseReservation(i.sourceReservation!.id)}
                      >
                        <LockOpen aria-hidden="true" className="size-4" />
                      </IconButton>
                    ) : (
                      '—'
                    ),
                },
              ]}
              renderMobile={(i) => (
                <div>
                  Phân bổ #{i.allocationId} · {i.sourceReservation?.quantity ?? '—'} ·{' '}
                  {i.sourceReservation?.status}
                  <p>Tập kết: {i.stagingReservation?.quantity ?? '—'}</p>
                  {i.sourceReservation?.status === RECORD_STATUS.ACTIVE &&
                    canRelease &&
                    can(PERMISSION.OUTBOUND.RELEASE) && (
                      <IconButton
                        tone="danger"
                        aria-label={`Giải phóng khoản giữ #${i.sourceReservation.id}`}
                        title="Giải phóng khoản giữ"
                        disabled={actions.busy}
                        onClick={() => void releaseReservation(i.sourceReservation!.id)}
                      >
                        <LockOpen aria-hidden="true" className="size-4" />
                      </IconButton>
                    )}
                </div>
              )}
            />
          )}
        </>
      )}
      {hasWeight && (
        <div ref={weightRef} className="space-y-3 scroll-mt-4">
          <h3 className="font-semibold">Cân thực tế theo dòng hàng</h3>
          <p className="text-sm text-[#647068]">
            Cân sau khi soạn đủ, trước khi đóng gói. Lượng cân quyết định lượng xuất và tiền hàng;
            phần chênh lệch phải được lấy thêm hoặc trả về vị trí nguồn.
          </p>
          <WorkflowFeedback error={u.error} loading={u.loading} onRetry={() => void u.reload()} />
          <fieldset disabled={weightDisabled} className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Dòng hàng cân"
              value={f.lineId}
              options={weightOptions}
              onValueChange={f.setLineId}
            />
            <SelectField
              label="Đơn vị cân"
              value={f.uomId}
              options={uomOptions}
              onValueChange={f.setUomId}
            />
            <TextField
              label="Số lượng lý thuyết"
              type="number"
              min="0.0001"
              step="0.0001"
              value={f.theoretical}
              readOnly
              onValueChange={() => {}}
            />
            <TextField
              label="Khối lượng thực tế"
              data-catch-weight-input="true"
              type="number"
              min="0.0001"
              step="0.0001"
              value={f.weight}
              onValueChange={f.setWeight}
            />
            <TextField label="Ghi chú cân" value={f.note} onValueChange={f.setNote} />
            <Button className="min-h-11" onClick={() => void f.submit()}>
              Ghi nhận cân
            </Button>
          </fieldset>
          {order.items.flatMap((l) =>
            (l.weights ?? []).map((w) => (
              <p key={w.id}>
                Dòng #{l.id}: {w.actualWeight} {w.uom?.code} / {w.theoreticalQuantity} đơn vị lý
                thuyết
              </p>
            ))
          )}
          {onBackToPacking && (
            <Button
              variant="outline"
              className="min-h-11"
              disabled={actions.busy}
              onClick={onBackToPacking}
            >
              Quay lại đóng gói
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
