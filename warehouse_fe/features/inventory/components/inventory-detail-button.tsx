'use client';
import { useInventoryDetail } from '../hooks/use-inventory-detail';
import { StockAdjustmentRequest } from '@/features/stock-adjustments/components/stock-adjustment-request';
import { PERMISSION, RESERVATION_STATUS } from '@/constants';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Eye, MapPin, Package, Tags } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { StatusBadge } from '@/components/common/status-badge';
import { formatDecimalText as quantity } from '@/lib/numeric-contract';
import type { InventoryReservation } from '../types/inventory.types';

function dateOnly(value: string | null | undefined) {
  return value ? new Date(value).toLocaleDateString('vi-VN') : '—';
}

function dateTime(value: string) {
  return new Date(value).toLocaleString('vi-VN');
}

function reservationStatus(status: string) {
  if (status === RESERVATION_STATUS.ACTIVE) return { label: 'Đang giữ', tone: 'warning' as const };
  if (status === RESERVATION_STATUS.RELEASED)
    return { label: 'Đã giải phóng', tone: 'neutral' as const };
  if (status === RESERVATION_STATUS.EXPIRED) return { label: 'Hết hạn', tone: 'danger' as const };
  return { label: status, tone: 'neutral' as const };
}

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone: 'neutral' | 'warning' | 'success';
}) {
  const styles = {
    neutral: 'border-[#E1E6E3] bg-[#F7F9F8] text-[#26332B]',
    warning: 'border-[#F1DEC0] bg-[#FFF8E8] text-[#8A5B16]',
    success: 'border-[#CCE5D7] bg-[#EAF7F0] text-[#167341]',
  };
  return (
    <div className={`min-w-0 rounded-lg border p-2.5 sm:p-4 ${styles[tone]}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-75">{label}</p>
      <p
        className={`mt-2 ${tone === 'success' ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'} break-words font-bold tabular-nums`}
      >
        {quantity(value)}
      </p>
    </div>
  );
}

function ReservationMobile({ reservation }: { reservation: InventoryReservation }) {
  const status = reservationStatus(reservation.status);
  return (
    <div className="space-y-2">
      <p className="font-semibold text-[#26332B]">{reservation.referenceId}</p>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={status.label} tone={status.tone} />
        <span>{quantity(reservation.quantity)}</span>
      </div>
      <p className="text-xs text-[#77827B]">{dateTime(reservation.reservedAt)}</p>
    </div>
  );
}

export function InventoryDetailButton({ id }: { id: string }) {
  const { can, open, setOpen, r, location } = useInventoryDetail({ id });

  return (
    <>
      <Button
        type="button"
        variant="link"
        className="h-auto px-0 py-1 text-xs"
        aria-label={`Xem tồn #${id}`}
        title="Xem tồn"
        disabled={!can(PERMISSION.INVENTORY.READ)}
        onClick={() => setOpen(true)}
      >
        <Eye aria-hidden="true" className="size-3.5" /> Xem chi tiết
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl gap-0 overflow-hidden bg-[#F7F9F8] p-0 sm:p-0">
          <DialogHeader className="border-b border-[#E1E6E3] bg-white px-6 py-5 pr-12">
            <DialogTitle>Dòng tồn #{id}</DialogTitle>
            <DialogDescription>Số dư mới nhất từ hệ thống kho.</DialogDescription>
          </DialogHeader>

          <div className="min-w-0 max-h-[calc(100dvh-9rem)] space-y-3 [overflow-wrap:anywhere] overflow-y-auto p-4 sm:p-4">
            <WorkflowFeedback error={r.error} loading={r.loading} onRetry={() => void r.reload()} />
            {r.data && (
              <>
                <>
                  {r.data.isBlocked && (
                    <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                      Dòng tồn đang chờ duyệt sai lệch; lượng khả dụng hiển thị chưa được phép phân
                      bổ.
                    </p>
                  )}
                </>
                <section aria-label="Số lượng tồn" className="grid grid-cols-3 gap-2 sm:gap-3">
                  <MetricCard label="Tổng tồn" value={r.data.qtyOnHand} tone="neutral" />
                  <MetricCard label="Giữ hàng" value={r.data.qtyReserved} tone="warning" />
                  <MetricCard label="Khả dụng" value={r.data.qtyAvailable} tone="success" />
                </section>

                <Card as="section" shadow="subtle" className="grid gap-3 p-4 sm:grid-cols-2 sm:p-3">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <Package aria-hidden="true" className="mt-0.5 size-5 text-[#647068]" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[#77827B]">
                          Sản phẩm
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-[#26332B]">
                            {r.data.sku?.name ?? `SKU #${r.data.skuId}`}
                          </p>
                          <span className="rounded bg-[#F1F3F2] px-1.5 py-0.5 font-mono text-xs text-[#77827B]">
                            #{r.data.skuId}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-[#647068]">
                          {r.data.sku?.skuCode ?? 'Cần quyền xem SKU để đọc tên và mã sản phẩm.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <MapPin aria-hidden="true" className="mt-0.5 size-5 text-[#647068]" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[#77827B]">
                          Vị trí
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <p className="break-words font-semibold text-[#26332B]">{location}</p>
                          <span className="rounded bg-[#F1F3F2] px-1.5 py-0.5 font-mono text-xs text-[#77827B]">
                            #{r.data.locationId}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E1E6E3] bg-[#FAFCFB] p-4">
                    <div className="flex items-center gap-2">
                      <Tags aria-hidden="true" className="size-5 text-[#647068]" />
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#77827B]">
                        Thông tin lô
                      </p>
                    </div>
                    {r.data.lot ? (
                      <div className="mt-3 space-y-3">
                        <span className="inline-flex rounded-md bg-[#E9F1FC] px-2.5 py-1 font-mono text-sm font-semibold text-[#2563A8]">
                          {r.data.lot.lotNo}
                        </span>
                        <dl className="grid grid-cols-[3rem_1fr] gap-2 text-sm">
                          <dt className="text-[#77827B]">NSX</dt>
                          <dd className="font-medium text-[#425047]">
                            {dateOnly(r.data.lot.manufacturedAt)}
                          </dd>
                          <dt className="text-[#77827B]">HSD</dt>
                          <dd className="font-medium text-[#425047]">
                            {dateOnly(r.data.lot.expiryDate)}
                          </dd>
                        </dl>
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-[#77827B]">SKU không quản lý theo lô.</p>
                    )}
                  </div>
                </Card>

                <StockAdjustmentRequest
                  key={`${r.data.id}:${r.data.isBlocked}`}
                  inventory={r.data}
                  onSaved={r.reload}
                />
                <section aria-labelledby={`reservation-title-${id}`}>
                  <h3
                    id={`reservation-title-${id}`}
                    className="mb-3 text-sm font-semibold text-[#26332B]"
                  >
                    Chi tiết giữ hàng ({r.data.reservations.length})
                  </h3>
                  <DataTable
                    items={r.data.reservations}
                    getKey={(reservation) => reservation.id}
                    emptyText="Không có khoản giữ hàng."
                    columns={[
                      {
                        id: 'reference',
                        header: 'Mã phiếu',
                        render: (reservation) => reservation.referenceId,
                      },
                      {
                        id: 'quantity',
                        header: 'Số lượng',
                        render: (reservation) => quantity(reservation.quantity),
                      },
                      {
                        id: 'status',
                        header: 'Trạng thái',
                        render: (reservation) => {
                          const status = reservationStatus(reservation.status);
                          return <StatusBadge status={status.label} tone={status.tone} />;
                        },
                      },
                      {
                        id: 'time',
                        header: 'Thời gian',
                        render: (reservation) => dateTime(reservation.reservedAt),
                      },
                    ]}
                    renderMobile={(reservation) => <ReservationMobile reservation={reservation} />}
                  />
                </section>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
