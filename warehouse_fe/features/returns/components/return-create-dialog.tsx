'use client';
import { returnCreateSteps } from '../schemas/return-form-steps';
import { Card } from '@/components/ui/card';
import { RETURN_DISPOSITION, PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { FormStep } from '@/components/ui/form-steps';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Pagination } from '@/components/ui/pagination';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useReturnCreate } from '../hooks/use-return-create';
import { returnLineKey } from '../utils/return.utils';
import { ReturnLineEditor } from './return-line-editor';
export function ReturnCreateDialog({
  warehouseId,
  open,
  onOpenChange,
  onSaved,
}: {
  warehouseId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void | Promise<void>;
}) {
  const { can } = useWmsSession();
  const f = useReturnCreate(warehouseId, open, onSaved);
  const locked = f.action.busy || Boolean(f.action.pending);
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!f.action.busy) onOpenChange(value);
      }}
    >
      <FormDialogContent
        className="max-w-3xl"
        busy={f.action.busy}
        onCancel={() => onOpenChange(false)}
        steps={returnCreateSteps(f)}
        header={
          <DialogHeader>
            <DialogTitle>Tiếp nhận hàng trả</DialogTitle>
            <DialogDescription>
              Chọn đơn xuất đã giao. Số lượng được kiểm tra cộng dồn theo dòng đơn và lô.
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={f.action.busy}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <PrimaryButton
              type="submit"
              disabled={
                f.action.busy ||
                !can(PERMISSION.OUTBOUND.RETURN) ||
                (!f.action.pending &&
                  (!f.canCreate ||
                    !f.quota.data ||
                    Boolean(f.quota.data.legacyUnlinkedCount) ||
                    !f.catalogs.locations.data))
              }
            >
              {f.action.busy
                ? 'Đang xử lý…'
                : f.action.pending
                  ? 'Gửi lại cùng phiếu'
                  : 'Tạo phiếu trả'}
            </PrimaryButton>
          </DialogFooter>
        }
        onSubmit={(e) => {
          e.preventDefault();
          void f.submit();
        }}
      >
        <WorkflowFeedback error={f.action.error} success={f.action.success} />
        {f.action.pending && (
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm">
            Đang giữ yêu cầu {f.action.pending.returnNo} cho đơn {f.action.pending.originalOrderNo}.
            Nhấn gửi lại để kiểm tra và tiếp tục cùng phiếu; không tạo mã mới.
          </p>
        )}
        {f.action.pending && (
          <Card className="p-3 text-sm">
            <p className="whitespace-pre-wrap">Lý do: {f.action.pending.returnReason}</p>
            <p className="whitespace-pre-wrap">Biên bản: {f.action.pending.note || '—'}</p>
            <ul className="mt-2 space-y-1">
              {f.action.pending.items.map((item, index) => (
                <li key={index}>
                  {f.quota.data?.items.find(
                    (line) =>
                      line.orderLineId === item.orderLineId && line.lotId === (item.lotId ?? null)
                  )?.skuCode || `SKU ${item.skuId}`}{' '}
                  · {item.returnedQuantity} đơn vị cơ sở ·{' '}
                  {item.disposition === RETURN_DISPOSITION.RESTOCK
                    ? 'Bán lại'
                    : item.disposition === RETURN_DISPOSITION.DAMAGED
                      ? 'Hàng lỗi'
                      : 'Chờ kiểm tra'}
                </li>
              ))}
            </ul>
          </Card>
        )}
        {!f.canCreate && !f.action.pending && (
          <p role="alert">Cần quyền trả hàng, xem đơn xuất và xem vị trí kho để tiếp nhận.</p>
        )}
        <fieldset disabled={locked} className="space-y-3">
          <FormStep index={0}>
            <p className="text-xs text-muted-foreground">
              Hàng trả được nhận tại kho của đơn xuất gốc.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Tìm đơn đã giao">
                <Input
                  className="mt-1"
                  value={f.search}
                  onChange={(e) => f.changeSearch(e.target.value)}
                />
              </FormField>
              <FormField label="Đơn xuất gốc">
                <Select
                  className="mt-1"
                  value={f.orderId ?? ''}
                  onChange={(e) => f.selectOrder(e.target.value)}
                >
                  <option value="">Chọn đơn đã giao</option>
                  {(f.orders.data?.items ?? []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNo} · {o.customerName}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <WorkflowFeedback
              error={f.orders.error}
              loading={f.orders.loading}
              onRetry={() => void f.orders.reload()}
            />
            {f.orders.data && (
              <Pagination
                total={f.orders.data.pagination.total}
                page={f.page}
                pageSize={f.pageSize}
                onPageSizeChange={(n) => {
                  f.setPageSize(n);
                  f.setPage(1);
                  f.selectOrder('');
                }}
                onPageChange={(page) => {
                  f.setPage(page);
                  f.selectOrder('');
                }}
              />
            )}
            <WorkflowFeedback
              error={f.quota.error || f.catalogs.locations.error}
              loading={f.quota.loading || f.catalogs.locations.loading}
              onRetry={() => {
                void f.quota.reload();
                void f.catalogs.locations.reload();
              }}
            />
            {Boolean(f.quota.data?.legacyUnlinkedCount) && (
              <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">
                Kho có {f.quota.data?.legacyUnlinkedCount} phiếu cũ chưa liên kết đơn. Cần đối soát
                trước khi nhận thêm.
              </p>
            )}
          </FormStep>
          <FormStep index={1}>
            {f.quota.data?.items.map((line) => (
              <ReturnLineEditor
                key={returnLineKey(line)}
                label={`${line.skuCode} · ${line.lotNo ?? 'Không lô'} · Dòng ${line.orderLineId}`}
                max={line.remainingQuantity}
                value={
                  f.values[returnLineKey(line)] ?? {
                    quantity: '',
                    disposition: RETURN_DISPOSITION.RESTOCK,
                    locationId: '',
                  }
                }
                onChange={(value) => f.changeLine(returnLineKey(line), value)}
                locationsHref={f.locationsHref}
                locations={f.catalogs.locations.data ?? []}
                locationsLoading={f.catalogs.locations.loading}
                locationsError={f.catalogs.locations.error}
                onReloadLocations={() => void f.catalogs.locations.reload()}
                warehouseId={warehouseId}
              />
            ))}
          </FormStep>
          <FormStep index={2}>
            <FormField label="Mã phiếu trả">
              <Input
                className="mt-1"
                maxLength={100}
                placeholder="Tự tạo khi xác nhận"
                value={f.returnNo}
                onChange={(e) => f.setReturnNo(e.target.value)}
              />
            </FormField>
            <FormField label="Lý do trả hàng" required>
              <Textarea
                className="mt-1"
                required={!locked}
                maxLength={2000}
                value={f.reason}
                onChange={(e) => f.setReason(e.target.value)}
              />
            </FormField>
            <FormField label="Biên bản kiểm tra / Ghi chú">
              <Textarea
                className="mt-1"
                maxLength={4000}
                value={f.note}
                onChange={(e) => f.setNote(e.target.value)}
              />
            </FormField>
            <div className="rounded border bg-muted/20 p-3 text-sm">
              <p>
                Đơn gốc: <strong>{f.quota.data?.originalOrderNo}</strong>
              </p>
              <ul className="mt-2 space-y-1">
                {f.quota.data?.items.map((line) => {
                  const value = f.values[returnLineKey(line)];
                  return value?.quantity.trim() ? (
                    <li key={returnLineKey(line)}>
                      {line.skuCode} · {line.lotNo || 'Không lô'} · {value.quantity} đơn vị cơ sở ·{' '}
                      {
                        f.catalogs.locations.data?.find(
                          (loc) => String(loc.id) === value.locationId
                        )?.fullPath
                      }
                    </li>
                  ) : null;
                })}
              </ul>
            </div>
          </FormStep>
        </fieldset>
      </FormDialogContent>
    </Dialog>
  );
}
