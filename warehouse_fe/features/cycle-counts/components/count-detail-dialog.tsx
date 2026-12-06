'use client';
import { useCountDetail } from '../hooks/use-count-detail';
import { OperationAssignmentPanel } from '@/features/operations/components/operation-assignment-panel';
import { Card } from '@/components/ui/card';
import { COUNT_STATUS, ADJUSTMENT_STATUS } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DataTable } from '@/components/ui/data-table';
import { Button, IconButton } from '@/components/ui/button';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { StatusBadge } from '@/components/common/status-badge';
import { reportQuantity as qty } from '@/features/reports/utils/report.utils';
import { CheckCheck, ChevronRight, Info, MapPin } from 'lucide-react';
import { useCycleCountAction } from '../hooks/use-cycle-count-action';
import { COUNT_STATUSES, COUNT_ACTION_LABELS } from '../cycle-count.constants';
import type { CycleCount, CountItem } from '../types/cycle-count.types';

function statusTone(status: CycleCount['status']): 'info' | 'warning' | 'success' | 'danger' {
  if (status === COUNT_STATUS.IN_PROGRESS) return 'info';
  if (status === COUNT_STATUS.PENDING_APPROVAL) return 'warning';
  if (status === COUNT_STATUS.COMPLETED) return 'success';
  return 'danger';
}

function LocationBreadcrumb({ value }: { value: string }) {
  const segments = value.split('/').filter(Boolean);
  return (
    <nav aria-label="Phạm vi kiểm kê" className="flex min-w-0 flex-wrap items-center gap-1.5">
      {segments.map((segment, index) => (
        <span key={`${segment}-${index}`} className="contents">
          {index > 0 && <ChevronRight aria-hidden="true" className="size-3.5 text-[#A0AAA4]" />}
          <span className="rounded-md bg-[#F2F4F3] px-2 py-1 font-mono text-xs font-medium text-[#59665E]">
            {segment}
          </span>
        </span>
      ))}
    </nav>
  );
}

export function CountDetailDialog({
  warehouseId,
  id,
  onClose,
  onSaved,
}: {
  warehouseId: number;
  id: string;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { r } = useCountDetail({ warehouseId, id });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {r.data ? (
        <CountDetail
          key={`${r.data.updatedAt}:${r.data.status}`}
          count={r.data}
          onSaved={async () => {
            await r.reload();
            await onSaved();
          }}
          onRefresh={() => r.reload()}
        />
      ) : (
        <DialogContent className="max-w-2xl bg-white">
          <DialogTitle className="pr-0">Đợt kiểm kê #{id}</DialogTitle>
          <DialogDescription>Đang tải thông tin kiểm kê và các dòng tồn.</DialogDescription>
          <WorkflowFeedback loading={r.loading} error={r.error} onRetry={() => void r.reload()} />
        </DialogContent>
      )}
    </Dialog>
  );
}
function CountDetail({
  count,
  onSaved,
  onRefresh,
}: {
  count: CycleCount;
  onSaved: () => void | Promise<void>;
  onRefresh: () => void | Promise<void>;
}) {
  const { user } = useWmsSession();
  const f = useCycleCountAction(count, onSaved);
  const { editable, value, reviewing, confirmationText } = f;
  const editor = (i: CountItem) =>
    editable ? (
      <div className="flex items-center justify-center gap-1.5">
        <Input
          aria-label={`Thực đếm ${i.skuCode} ${i.lotNo ?? 'không lô'} ${i.locationCode}`}
          type="number"
          min={0}
          step="0.0001"
          className="w-28 bg-white text-center"
          value={value(i)}
          onChange={(e) => f.changeCount(i, e.target.value)}
        />
        <IconButton
          tone="success"
          type="button"
          className="shrink-0 border border-[#DDE3DF] bg-white"
          aria-label={`Khớp tồn hệ thống ${i.skuCode}`}
          title="Điền bằng tồn hệ thống"
          onClick={() => f.matchSystem(i)}
        >
          <CheckCheck aria-hidden="true" className="size-4" />
        </IconButton>
      </div>
    ) : (
      qty(i.countedQuantity ?? undefined)
    );
  return (
    <FormDialogContent
      className="max-w-6xl [&_[data-slot=dialog-body]]:bg-[#F7F9F8]"
      header={
        <DialogHeader className="flex-row flex-wrap items-center gap-2 space-y-0">
          <DialogTitle className="pr-0">Đợt kiểm kê #{count.id}</DialogTitle>
          <StatusBadge status={COUNT_STATUSES[count.status]} tone={statusTone(count.status)} />
          <DialogDescription className="sr-only">
            Chi tiết các dòng tồn và số lượng thực đếm của đợt kiểm kê.
          </DialogDescription>
        </DialogHeader>
      }
      footer={
        f.kind ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <Button variant="outline" disabled={f.action.busy} onClick={() => f.setKind(null)}>
              Quay lại
            </Button>
            <Button disabled={f.action.busy || f.uncertain} onClick={() => void f.submit()}>
              Xác nhận {COUNT_ACTION_LABELS[f.kind].toLocaleLowerCase('vi-VN')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2 [&>button]:flex-1 sm:[&>button]:flex-none">
              <Button variant="outline" disabled={f.action.busy} onClick={() => void onRefresh()}>
                Làm mới phiếu
              </Button>
              {editable && (
                <Button
                  variant="dangerOutline"
                  disabled={f.action.busy}
                  onClick={() => f.setKind('cancel')}
                >
                  {COUNT_ACTION_LABELS.cancel}
                </Button>
              )}
              {reviewing && (
                <Button
                  variant="dangerOutline"
                  disabled={f.action.busy}
                  onClick={() => f.setKind('reject')}
                >
                  {COUNT_ACTION_LABELS.reject}
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2 [&>button]:flex-1 sm:[&>button]:flex-none">
              {editable && (
                <Button disabled={f.action.busy} onClick={() => f.setKind('submit')}>
                  {COUNT_ACTION_LABELS.submit}
                </Button>
              )}
              {reviewing && (
                <Button disabled={f.action.busy} onClick={() => f.setKind('approve')}>
                  {COUNT_ACTION_LABELS.approve}
                </Button>
              )}
            </div>
          </div>
        )
      }
    >
      <div className="flex items-start gap-3 rounded-lg border border-[#CFE0F4] bg-[#EDF5FF] px-4 py-3 text-sm text-[#285F95]">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p>Số lượng theo đơn vị cơ sở. Gửi đủ các dòng thực đếm, kể cả lượng bằng 0.</p>
      </div>

      <OperationAssignmentPanel
        type="COUNT"
        id={Number(count.id)}
        warehouseId={Number(count.warehouseId)}
        completed={
          count.status !== COUNT_STATUS.IN_PROGRESS &&
          count.status !== COUNT_STATUS.PENDING_APPROVAL
        }
      />
      <Card as="section" className="space-y-3 p-4" shadow="subtle">
        <div className="flex items-start gap-3">
          <MapPin aria-hidden="true" className="mt-1 size-4 shrink-0 text-[#647068]" />
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#77827B]">Phạm vi</p>
            <LocationBreadcrumb value={count.location.fullPath || count.location.code} />
          </div>
        </div>
        <div className="grid gap-2 border-t border-[#E7EBE8] pt-3 text-xs text-[#77827B] sm:grid-cols-2">
          <p>
            Người tạo: <span className="font-medium text-[#536158]">{count.createdByName}</span> ·{' '}
            {new Date(count.createdAt).toLocaleString('vi-VN')}
          </p>
          <p>
            Cập nhật: <span className="font-medium text-[#536158]">{count.updatedByName}</span> ·{' '}
            {new Date(count.updatedAt).toLocaleString('vi-VN')}
          </p>
        </div>
      </Card>

      <WorkflowFeedback error={f.action.error} success={f.action.success} />
      {f.uncertain && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Chưa xác định kết quả. Làm mới phiếu để kiểm tra trạng thái trước khi tiếp tục.
        </p>
      )}

      <DataTable
        items={count.items}
        getKey={(i) => i.id}
        emptyText="Phạm vi hiện không có dòng tồn. Có thể gửi kết quả rỗng để hoàn tất."
        columns={[
          {
            id: 'sku',
            header: 'SKU / Lô',
            truncate: false,
            render: (i) => (
              <div className="text-left">
                <p className="font-semibold text-[#26332B]">{i.skuCode}</p>
                <p className="mt-1 font-semibold text-[#354239]">{i.skuName}</p>
                <p className="mt-0.5 text-xs text-[#879189]">{i.lotNo ?? 'Không lô'}</p>
              </div>
            ),
          },
          { id: 'location', header: 'Ô kệ', render: (i) => i.locationCode },
          { id: 'system', header: 'Tồn hệ thống', render: (i) => qty(i.systemQuantity) },
          {
            id: 'counted',
            header: 'Thực đếm',
            headerClassName: 'bg-[#FFF9E6]',
            className: 'bg-[#FFFCF2]',
            truncate: false,
            render: editor,
          },
          {
            id: 'variance',
            header: editable ? 'Chênh lệch tạm tính' : 'Chênh lệch',
            render: (i) => <span className={f.variance(i).className}>{f.variance(i).text}</span>,
          },
        ]}
        renderMobile={(i) => (
          <div className="space-y-2">
            <p className="font-semibold text-[#26332B]">{i.skuCode}</p>
            <p className="font-semibold text-[#354239]">{i.skuName}</p>
            <p className="text-xs text-[#879189]">
              {i.lotNo ?? 'Không lô'} · {i.locationCode}
            </p>
            <p>Tồn hệ thống: {qty(i.systemQuantity)}</p>
            <div className="rounded-lg bg-[#FFFCF2] p-2">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#8A6B22]">
                Thực đếm
              </p>
              {editor(i)}
            </div>
            <p>
              Chênh lệch: <span className={f.variance(i).className}>{f.variance(i).text}</span>
            </p>
          </div>
        )}
      />

      {count.adjustment && (
        <Card className="p-3 text-sm">
          <h3 className="font-semibold">Phiếu chênh lệch #{count.adjustment.id}</h3>
          <p>
            Trạng thái:{' '}
            {count.adjustment.status === ADJUSTMENT_STATUS.PENDING
              ? 'Chờ quản lý ký duyệt'
              : count.adjustment.status === ADJUSTMENT_STATUS.APPROVED
                ? 'Đã duyệt'
                : 'Đã từ chối'}
          </p>
          <p>
            Tạo bởi {count.adjustment.createdByName} ·{' '}
            {new Date(count.adjustment.createdAt).toLocaleString('vi-VN')}
          </p>
          <p>
            Cập nhật bởi {count.adjustment.updatedByName} ·{' '}
            {new Date(count.adjustment.updatedAt).toLocaleString('vi-VN')}
          </p>
        </Card>
      )}
      {count.status === COUNT_STATUS.PENDING_APPROVAL && count.createdBy === user.id && (
        <p className="text-sm">
          Người tạo không được tự duyệt hoặc từ chối phiếu chênh lệch. Cần một người khác có quyền
          điều chỉnh tồn.
        </p>
      )}
      {f.kind && (
        <Card className="space-y-2 border-amber-200 bg-amber-50 p-4">
          <p className="font-semibold text-amber-900">Xác nhận: {COUNT_ACTION_LABELS[f.kind]}?</p>
          <p className="text-sm text-amber-800">{confirmationText}</p>
        </Card>
      )}
    </FormDialogContent>
  );
}
