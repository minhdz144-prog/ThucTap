'use client';
import { Checkbox } from '@/components/ui/checkbox';
import { Card } from '@/components/ui/card';

import { RETURN_DISPOSITION, PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Textarea } from '@/components/ui/textarea';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useReturnAction } from '../hooks/use-return-action';
import type { ReturnReceipt, ReturnAction } from '../types/return.types';
import { ReturnLineEditor } from './return-line-editor';
const LABELS = {
  qc: 'Xác nhận kết quả QC',
  destroy: 'Hủy hàng lỗi khỏi tồn kho',
  reverse: 'Đảo toàn bộ phiếu trả',
};
export function ReturnActionForm({
  receipt,
  kind,
  onSaved,
}: {
  receipt: ReturnReceipt;
  kind: ReturnAction;
  onSaved: () => void | Promise<void>;
}) {
  const { can } = useWmsSession();
  const f = useReturnAction(receipt, kind, onSaved);
  const { eligible, locked } = f;
  return (
    <Card
      as="form"
      surface="muted"
      className="space-y-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void f.submit();
      }}
    >
      <h3 className="font-semibold">{LABELS[kind]}</h3>
      <WorkflowFeedback error={f.action.error} success={f.action.success} />
      {f.action.pending && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm">
          Đang giữ thao tác {f.action.pending.operationNo}. Gửi lại cùng nội dung để kiểm tra kết
          quả an toàn.
        </p>
      )}
      {f.action.pending && (
        <Card className="p-3 text-sm">
          {'reason' in f.action.pending && (
            <p className="whitespace-pre-wrap">Lý do: {f.action.pending.reason}</p>
          )}
          {'note' in f.action.pending && (
            <p className="whitespace-pre-wrap">Biên bản: {f.action.pending.note || '—'}</p>
          )}
          {'items' in f.action.pending && (
            <ul className="space-y-1">
              {f.action.pending.items.map((item, index) => (
                <li key={index}>
                  {'receiptEntryId' in item
                    ? receipt.items.find((line) => line.receiptEntryId === item.receiptEntryId)
                        ?.skuCode || 'Hàng trả'
                    : 'Hàng lỗi'}{' '}
                  · {item.quantity} đơn vị cơ sở
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {kind === 'qc' && !can(PERMISSION.LOCATION.READ) && (
        <p role="alert">Cần quyền xem vị trí để chọn ô kệ nhận sau QC.</p>
      )}
      {!eligible && !f.action.pending && (
        <p className="text-sm">Phiếu hiện không có lượng hàng đủ điều kiện cho thao tác này.</p>
      )}
      <fieldset disabled={locked} className="space-y-3">
        {kind === 'qc' && (
          <>
            <WorkflowFeedback
              error={f.catalogs.locations.error}
              loading={f.catalogs.locations.loading}
              onRetry={() => void f.catalogs.locations.reload()}
            />
            {f.qcSummaries.map((i) => (
              <div key={i.receiptEntryId}>
                <p className="text-sm" role="status">
                  {i.skuCode}: Nhận {i.quantityExact} = Bán lại {i.restocked} + Hàng lỗi {i.damaged}{' '}
                  + Còn chờ {i.remaining} · Đang nhập {i.entering} đơn vị cơ sở
                </p>
              </div>
            ))}
            {f.qcRows.map((i) => (
              <div key={i.receiptEntryId} className="space-y-2">
                <ReturnLineEditor
                  label={`${i.skuCode} · ${i.lotNo ?? 'Không lô'} · ${i.targetLocationCode}`}
                  max={i.remaining}
                  value={
                    f.values[i.receiptEntryId] ?? {
                      quantity: '',
                      disposition: RETURN_DISPOSITION.RESTOCK,
                      locationId: '',
                    }
                  }
                  onChange={(value) => f.changeLine(i.receiptEntryId, value)}
                  warehouseId={receipt.warehouseId}
                  locationsHref={f.locationsHref}
                  locations={f.catalogs.locations.data ?? []}
                  locationsLoading={f.catalogs.locations.loading}
                  locationsError={f.catalogs.locations.error}
                  onReloadLocations={() => void f.catalogs.locations.reload()}
                  qc
                />
              </div>
            ))}
          </>
        )}
        {kind === 'destroy' && (
          <>
            <p className="text-sm">
              Thao tác trừ tồn hàng lỗi thực tế. Số lượng đã hủy vẫn tính vào lượng đã trả của đơn.
            </p>
            {f.sources.map((i) => (
              <ReturnLineEditor
                key={i.id}
                label={`${i.skuCode} · ${i.lotNo ?? 'Không lô'} · Vị trí ${i.locationId}`}
                max={i.remaining}
                value={
                  f.values[i.id] ?? {
                    quantity: '',
                    disposition: RETURN_DISPOSITION.DAMAGED,
                    locationId: '',
                  }
                }
                onChange={(value) => f.changeLine(i.id, value)}
                warehouseId={receipt.warehouseId}
                locations={[]}
                destruction
              />
            ))}
          </>
        )}
        {kind === 'reverse' && (
          <p className="text-sm">
            Đảo toàn bộ lượng nhận của phiếu và khôi phục lượng còn được trả của đơn. Chỉ áp dụng
            khi phiếu chưa QC hoặc hủy hàng.
          </p>
        )}
        {kind === 'qc' ? (
          <FormField label="Biên bản QC / Ghi chú">
            <Textarea
              className="mt-1"
              maxLength={4000}
              value={f.note}
              onChange={(e) => f.setNote(e.target.value)}
            />
          </FormField>
        ) : (
          <FormField label="Lý do" required>
            <Textarea
              className="mt-1"
              required={!locked}
              maxLength={2000}
              value={f.reason}
              onChange={(e) => f.setReason(e.target.value)}
            />
          </FormField>
        )}
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            className="mt-1"
            checked={f.confirmed}
            onChange={(e) => f.setConfirmed(e.target.checked)}
          />
          Tôi đã kiểm tra số lượng, phân loại và xác nhận thao tác này.
        </label>
      </fieldset>
      <Button
        type="submit"
        variant={kind === 'qc' ? 'primary' : 'outline'}
        className={kind === 'qc' ? '' : 'text-red-700'}
        disabled={
          f.action.busy ||
          !can(PERMISSION.OUTBOUND.RETURN) ||
          (!f.action.pending &&
            (!eligible ||
              !f.confirmed ||
              (kind === 'qc' && (!can(PERMISSION.LOCATION.READ) || !f.catalogs.locations.data))))
        }
      >
        {f.action.busy ? 'Đang xử lý…' : f.action.pending ? 'Gửi lại cùng thao tác' : LABELS[kind]}
      </Button>
    </Card>
  );
}
