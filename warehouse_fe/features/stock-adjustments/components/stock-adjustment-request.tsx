'use client';
import { useStockAdjustmentRequest } from '../hooks/use-stock-adjustment-request';
import { PERMISSION } from '@/constants';
import { TextField } from '@/components/ui/fields';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { InventoryDetail } from '@/features/inventory/types/inventory.types';
export function StockAdjustmentRequest({
  inventory,
  onSaved,
  onBusyChange,
}: {
  inventory: InventoryDetail;
  onSaved: () => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const {
    can,
    actions,
    unit,
    counted,
    setCounted,
    reason,
    setReason,
    uncertain,
    submit,
    difference,
  } = useStockAdjustmentRequest({ inventory, onSaved, onBusyChange });
  if (!can(PERMISSION.STOCK.ADJUST)) return null;
  return (
    <Card as="section" className="space-y-3 p-4">
      <h3 className="font-semibold">Yêu cầu điều chỉnh tồn</h3>
      <p className="text-sm text-[#647068]">
        Tồn vật lý chỉ thay đổi khi được người khác duyệt. Xem trạng thái trong Kiểm kê & Phiếu
        chênh lệch.
      </p>
      {inventory.isBlocked && (
        <p role="status" className="rounded bg-amber-50 p-3 text-sm text-amber-800">
          Dòng tồn đang chờ duyệt điều chỉnh; đã tạm ngừng phân bổ.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Hệ thống: {String(inventory.qtyOnHand)} {unit} · Đang giữ: {String(inventory.qtyReserved)}{' '}
        {unit}
        {difference !== undefined ? ` · Chênh lệch: ${difference}` : ''}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="space-y-3"
      >
        <fieldset
          disabled={actions.busy || uncertain || inventory.isBlocked}
          className="grid gap-3 sm:grid-cols-2"
        >
          <TextField
            label={`Số lượng thực đếm (${unit})`}
            type="number"
            min="0"
            step="0.0001"
            required
            value={counted}
            onValueChange={setCounted}
          />
          <TextField
            label="Lý do điều chỉnh"
            required
            maxLength={2000}
            value={reason}
            onValueChange={setReason}
          />
        </fieldset>
        <Button
          variant="outline"
          type="submit"
          disabled={actions.busy || uncertain || inventory.isBlocked}
        >
          Gửi yêu cầu điều chỉnh
        </Button>
        {uncertain && (
          <p role="status">
            Chưa xác định kết quả gửi. Tải lại dòng tồn và kiểm tra danh sách yêu cầu trước khi gửi
            tiếp.
          </p>
        )}
      </form>
    </Card>
  );
}
