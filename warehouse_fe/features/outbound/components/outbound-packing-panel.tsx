'use client';
import { Card } from '@/components/ui/card';

import { ORDER_STATUS_GROUPS, ORDER_STATUS, PERMISSION, PACKAGE_STATUS } from '@/constants';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/fields';
import type { OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { OutboundDispatchHistory } from './outbound-dispatch-history';
import { useOutboundPacking } from '../hooks/use-outbound-packing';
import { formatQuantity as qty, packageRemaining } from '../utils/outbound.utils';
export function OutboundPackingPanel({
  order,
  actions,
  onEnterWeight,
}: {
  order: OutboundOrder;
  onEnterWeight?: () => void;
  actions: ReturnType<typeof useOutboundAction>;
}) {
  const {
    can,
    catchWeight,
    values,
    setValues,
    packageNo,
    setPackageNo,
    weight,
    setWeight,
    label,
    setLabel,
    carrier,
    setCarrier,
    tracking,
    setTracking,
    uncertain,
    resolvedPackage,
    recoverPackage,
    rows,
    createPackage,
    confirmPack,
    cancelPack,
    ship,
    selectedPackages,
    togglePackage,
    dispatchUncertain,
  } = useOutboundPacking(order, actions);
  return (
    <Card as="section" className="space-y-3 p-4">
      <h3 className="font-semibold">Đóng gói & xuất kho</h3>
      <p className="text-sm">
        Đã đóng gói {qty(order.progress.packedQuantity)} / {qty(order.progress.requiredQuantity)} ·
        Đã xuất {qty(order.progress.shippedQuantity)}
      </p>
      {catchWeight.missing && (
        <div role="status" className="space-y-2 rounded bg-amber-50 p-3 text-sm text-amber-800">
          <p>{catchWeight.message}</p>
          {catchWeight.allowed && onEnterWeight && (
            <Button
              variant="outline"
              className="min-h-11"
              disabled={actions.busy}
              onClick={onEnterWeight}
            >
              Nhập cân thực tế
            </Button>
          )}
        </div>
      )}
      {ORDER_STATUS_GROUPS.PACKABLE.includes(order.status) &&
        can(PERMISSION.OUTBOUND.PICK) &&
        !catchWeight.missing &&
        rows.length > 0 && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void createPackage();
            }}
          >
            <fieldset disabled={actions.busy || uncertain} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <TextField
                  label="Mã kiện"
                  required
                  maxLength={100}
                  value={packageNo}
                  onValueChange={setPackageNo}
                />
                <TextField
                  label="Khối lượng kiện (kg)"
                  type="number"
                  min="0.0001"
                  step="0.0001"
                  value={weight}
                  onValueChange={setWeight}
                />
                <TextField
                  label="Nhãn kiện"
                  maxLength={500}
                  value={label}
                  onValueChange={setLabel}
                />
              </div>
              {rows.map((a) => (
                <Card key={a.id} className="grid gap-2 bg-muted/40 p-3 sm:grid-cols-2">
                  <p className="text-sm">
                    {a.line.sku.skuCode} · Lô {a.inventory.lot?.lotNo ?? '—'} · Đã soạn, chưa vào
                    kiện: {qty(packageRemaining(order, a))}
                  </p>
                  <TextField
                    label={`Số lượng vào kiện · ${a.line.sku.skuCode} · ${a.inventory.location.code}`}
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    max={packageRemaining(order, a)}
                    value={values[a.id] ?? ''}
                    onValueChange={(v) => setValues((prev) => ({ ...prev, [a.id]: v }))}
                  />
                </Card>
              ))}
            </fieldset>
            {uncertain && resolvedPackage && (
              <Button variant="outline" onClick={recoverPackage}>
                Đã tìm thấy kiện {packageNo} · Bắt đầu kiện mới
              </Button>
            )}
            {uncertain && (
              <p role="alert" className="text-sm text-amber-800">
                Tải lại đơn để kiểm tra kiện {packageNo} đã được tạo chưa trước khi gửi tiếp.
              </p>
            )}
            <Button
              type="submit"
              data-outbound-next-action="true"
              disabled={actions.busy || uncertain}
            >
              Tạo kiện nháp
            </Button>
          </form>
        )}
      {order.packages.map((p) => (
        <Card key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
          <div>
            {p.status === PACKAGE_STATUS.PACKED && can(PERMISSION.OUTBOUND.SHIP) && (
              <label className="mr-3 inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={`Chọn kiện ${p.packageNo} để xuất`}
                  checked={selectedPackages.includes(String(p.id))}
                  disabled={actions.busy || dispatchUncertain}
                  onChange={() => togglePackage(String(p.id))}
                />
                Chọn xuất
              </label>
            )}
            <strong>{p.packageNo}</strong> ·{' '}
            {p.status === PACKAGE_STATUS.DRAFT
              ? 'Nháp'
              : p.status === PACKAGE_STATUS.PACKED
                ? 'Đã xác nhận'
                : p.status === PACKAGE_STATUS.SHIPPED
                  ? 'Đã xuất'
                  : 'Đã hủy'}
            <p>
              {p.items.length} phân bổ · {qty(p.items.reduce((s, i) => s + Number(i.quantity), 0))}{' '}
              đơn vị cơ sở {p.weight ? `· ${qty(p.weight)} kg` : ''} {p.label ?? ''}
            </p>
          </div>
          {p.status === PACKAGE_STATUS.DRAFT && can(PERMISSION.OUTBOUND.PICK) && (
            <div className="flex gap-2">
              <Button
                disabled={actions.busy}
                data-outbound-next-action="true"
                onClick={() => void confirmPack(p.id)}
              >
                Xác nhận đóng gói
              </Button>
              <Button
                variant="outline"
                disabled={actions.busy}
                onClick={() => void cancelPack(p.id)}
              >
                Hủy kiện
              </Button>
            </div>
          )}
        </Card>
      ))}
      {(order.status === ORDER_STATUS.PACKED || order.status === ORDER_STATUS.PARTIALLY_SHIPPED) &&
        can(PERMISSION.OUTBOUND.SHIP) && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void ship();
            }}
          >
            <fieldset
              disabled={actions.busy || dispatchUncertain}
              className="grid gap-3 sm:grid-cols-2"
            >
              <TextField
                label="Nhà vận chuyển"
                required
                maxLength={200}
                value={carrier}
                onValueChange={setCarrier}
              />
              <TextField
                label="Mã vận đơn"
                maxLength={100}
                value={tracking}
                onValueChange={setTracking}
              />
            </fieldset>
            {dispatchUncertain && (
              <p role="alert" className="text-sm text-amber-800">
                Chưa xác định kết quả. Thử lại sẽ dùng cùng mã yêu cầu và cùng các kiện; hệ thống
                chỉ trừ tồn một lần.
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              Kiện chưa xuất tiếp tục được giữ tại staging cho đơn này.
            </p>
            <Button
              type="submit"
              data-outbound-next-action="true"
              disabled={actions.busy || (!dispatchUncertain && !selectedPackages.length)}
            >
              {dispatchUncertain
                ? 'Kiểm tra và thử lại đợt xuất'
                : `Xuất ${selectedPackages.length} kiện đã chọn`}
            </Button>
          </form>
        )}
      {order.status === ORDER_STATUS.SHIPPED && (
        <p className="text-sm text-green-800">
          Đã bàn giao cho {order.carrierName} · Vận đơn {order.trackingNumber || '—'}
        </p>
      )}
      <OutboundDispatchHistory order={order} />
    </Card>
  );
}
