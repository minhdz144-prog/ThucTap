'use client';
import { canChooseSubstitution } from '../utils/outbound-permissions';
import { Card } from '@/components/ui/card';
import {
  ORDER_STATUS_GROUPS,
  ORDER_STATUS,
  PICK_TASK_STATUS,
  PERMISSION,
  ALLOCATION_STATUS,
  SHORTAGE_ACTION,
} from '@/constants';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { SelectField, TextField } from '@/components/ui/fields';
import { useWmsSession } from '@/features/auth/context/session-context';
import type { Sku } from '@/features/master-data/types/master-data.types';
import type { OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { useOutboundAllocation, useOutboundShortage } from '../hooks/use-outbound-allocation';
import { formatQuantity as qty, liveAllocations } from '../utils/outbound.utils';
type Actions = ReturnType<typeof useOutboundAction>;
export function OutboundAllocationPanel({
  order,
  actions,
  skus,
}: {
  order: OutboundOrder;
  actions: Actions;
  skus: Sku[];
}) {
  const { can } = useWmsSession();
  const { allocate, reserve, release } = useOutboundAllocation(order, actions);
  const editable = ORDER_STATUS_GROUPS.ALLOCATION_EDITABLE.includes(order.status);
  const shortageEditable = ORDER_STATUS_GROUPS.SHORTAGE_EDITABLE.includes(order.status);
  const plan = ORDER_STATUS_GROUPS.ALLOCATABLE.includes(order.status);
  const pendingPick = order.pickTask?.status === PICK_TASK_STATUS.REQUESTED;
  const allocations = liveAllocations(order);
  return (
    <Card as="section" id="outbound-allocation" className="overflow-hidden" shadow="subtle">
      <div className="flex flex-col gap-3 border-b border-[#E7EBE8] p-4 sm:flex-row sm:items-start sm:justify-between sm:p-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-[#26332B]">Phân bổ FEFO & giữ hàng</h3>
          <p className="mt-1 text-sm text-[#77827B]">
            {order.shelfLifePolicy
              ? 'Chọn lô có hạn dùng gần nhất và đủ số ngày còn hạn theo yêu cầu từng mặt hàng.'
              : 'Chọn lô theo FEFO và kiểm tra hạn dùng theo ngày giao.'}
            {order.shelfLifePolicy?.minimumExpiryDate &&
              ` HSD tối thiểu: ${order.shelfLifePolicy.minimumExpiryDate.split('-').reverse().join('/')}.`}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {plan && can(PERMISSION.OUTBOUND.ALLOCATE) && (
            <Button
              disabled={actions.busy}
              data-outbound-next-action={allocations.length === 0 ? 'true' : undefined}
              onClick={() => void allocate()}
            >
              Phân bổ FEFO
            </Button>
          )}
          {order.status !== ORDER_STATUS.PICKING &&
            ORDER_STATUS_GROUPS.SHORTAGE_EDITABLE.includes(order.status) &&
            allocations.length > 0 &&
            can(PERMISSION.OUTBOUND.RESERVE) && (
              <Button
                disabled={actions.busy}
                data-outbound-next-action="true"
                onClick={() => void reserve()}
              >
                Giữ hàng đã phân bổ
              </Button>
            )}
          {editable && allocations.length > 0 && can(PERMISSION.OUTBOUND.RELEASE) && (
            <Button variant="outline" disabled={actions.busy} onClick={() => void release()}>
              Giải phóng để phân bổ lại
            </Button>
          )}
        </div>
      </div>
      {order.shelfLifePolicy?.deliveryDateRequired && !order.deliveryDate && (
        <p
          role="status"
          className="mx-4 mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:mx-5"
        >
          Cần bổ sung ngày giao dự kiến trước khi phân bổ hàng.
        </p>
      )}
      {pendingPick && (
        <p className="mx-4 mt-4 rounded-lg bg-[#F2F6F4] px-3 py-2 text-sm sm:mx-5">
          Đã tạo phiếu soạn. Giải phóng phiếu trước khi đổi phương án thiếu hàng.
        </p>
      )}
      <div className="p-4 sm:p-3">
        <DataTable
          items={order.items}
          getKey={(line) => line.id}
          columns={[
            {
              id: 'sku',
              header: 'Sản phẩm',
              truncate: false,
              className: 'text-left',
              priority: 2,
              render: (line) => (
                <strong className="line-clamp-2">
                  {line.sku.skuCode} · {line.sku.name}
                </strong>
              ),
              renderDetail: (line) => (
                <div className="text-left">
                  <strong className="text-[#26332B]">
                    {line.sku.skuCode} · {line.sku.name}
                  </strong>
                  {line.allocations
                    .filter((allocation) => allocation.status !== ALLOCATION_STATUS.RELEASED)
                    .map((allocation) => (
                      <p key={allocation.id} className="mt-1 text-xs text-[#77827B]">
                        {allocation.inventory.location.fullPath ||
                          allocation.inventory.location.code}{' '}
                        · Lô {allocation.inventory.lot?.lotNo ?? 'Không có lô'} · HSD{' '}
                        {allocation.inventory.lot?.expiryDate?.slice(0, 10) ?? '—'} ·{' '}
                        {qty(allocation.quantity)}
                      </p>
                    ))}
                  {line.shortageActions.map((shortage) => (
                    <p key={shortage.id} className="mt-1 text-xs text-amber-800">
                      {shortage.action === SHORTAGE_ACTION.SHORT_SHIP
                        ? 'Giao phần có sẵn, hủy phần còn thiếu'
                        : shortage.action === SHORTAGE_ACTION.BACKORDER
                          ? 'Còn nợ hàng, giao sau'
                          : 'Đổi mặt hàng'}{' '}
                      · {qty(shortage.quantity)} {shortage.result?.backorderNo ?? ''}{' '}
                      {shortage.result?.note ?? ''}
                      {shortage.result?.substitutionAgreement && (
                        <span className="block">
                          Hệ số {shortage.result.substitutionAgreement.equivalentFactor} · lượng
                          thay thế {shortage.result.substitutionAgreement.replacementBaseQuantity} ·
                          giá {shortage.result.substitutionAgreement.replacementUnitPrice} · KH:{' '}
                          {shortage.result.substitutionAgreement.customerConfirmation}
                        </span>
                      )}
                    </p>
                  ))}
                </div>
              ),
            },
            {
              id: 'requested',
              header: 'Yêu cầu',
              render: (line) => (
                <div>
                  <span>
                    {qty(line.requestedQuantity)} {line.uom?.code ?? 'cơ sở'}
                  </span>
                  <p className="text-xs text-muted-foreground">
                    {qty(line.baseQuantity)} cơ sở · HSD sau giao:{' '}
                    {line.minimumShelfLifeDays ??
                      order.shelfLifePolicy?.minimumShelfLifeDays ??
                      '—'}{' '}
                    ngày
                  </p>
                </div>
              ),
            },
            { id: 'target', header: 'Cần xuất', render: (line) => qty(line.targetQuantity) },
            {
              id: 'amount',
              detailOnly: true,
              header: 'Thành tiền',
              render: (line) => Number(line.lineAmount ?? 0).toLocaleString('vi-VN'),
            },
            {
              id: 'allocated',
              header: 'Đã phân bổ',
              render: (line) => qty(line.allocatedQuantity),
            },
            {
              id: 'reserved',
              header: 'Đang giữ',
              render: (line) => qty(line.reservedQuantity),
            },
          ]}
          renderMobile={(line) => (
            <div className="space-y-3">
              <strong className="text-[#26332B]">
                {line.sku.skuCode} · {line.sku.name}
              </strong>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-[#77827B]">Yêu cầu</dt>
                  <dd className="font-semibold">
                    {qty(line.requestedQuantity)} {line.uom?.code ?? 'cơ sở'}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {qty(line.baseQuantity)} cơ sở
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#77827B]">Cần xuất</dt>
                  <dd className="font-semibold">{qty(line.targetQuantity)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#77827B]">Đã phân bổ</dt>
                  <dd className="font-semibold">{qty(line.allocatedQuantity)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#77827B]">Đang giữ</dt>
                  <dd className="font-semibold">{qty(line.reservedQuantity)}</dd>
                </div>
              </dl>
            </div>
          )}
        />
        {order.items
          .filter(
            (line) =>
              shortageEditable &&
              !pendingPick &&
              (order.status === ORDER_STATUS.PICKING
                ? Number(line.targetQuantity) > line.pickedQuantity
                : line.shortageQuantity > 0) &&
              can(PERMISSION.OUTBOUND.CREATE)
          )
          .map((line) => (
            <Card key={line.id} surface="muted" className="mt-3 p-3">
              <p className="text-sm font-semibold text-amber-800">
                {order.status === ORDER_STATUS.PICKING
                  ? 'Báo thiếu thực tế khi soạn'
                  : `Thiếu ${qty(line.shortageQuantity)}`}{' '}
                · {line.sku.skuCode}
              </p>
              <ShortageForm
                order={order}
                lineId={line.id}
                skuId={line.skuId}
                actions={actions}
                skus={skus}
              />
            </Card>
          ))}
      </div>
      {!!order.backorders.length && (
        <p className="border-t border-[#E7EBE8] px-4 py-3 text-sm sm:px-5">
          Đơn bổ sung: {order.backorders.map((o) => o.orderNo).join(', ')}. Tìm mã đơn trong danh
          sách để tiếp tục xử lý.
        </p>
      )}
    </Card>
  );
}
function ShortageForm({
  order,
  lineId,
  skuId,
  actions,
  skus,
}: {
  order: OutboundOrder;
  lineId: number;
  skuId: number;
  actions: Actions;
  skus: Sku[];
}) {
  const { roles } = useWmsSession();
  const substitutionAllowed = canChooseSubstitution(roles);
  const {
    action,
    setAction,
    substitute,
    setSubstitute,
    note,
    setNote,
    missingQuantity,
    setMissingQuantity,
    equivalentFactor,
    setEquivalentFactor,
    customerConfirmation,
    setCustomerConfirmation,
    substitutionReason,
    setSubstitutionReason,
    customerConfirmedAt,
    setCustomerConfirmedAt,
    uncertain,
    submit,
  } = useOutboundShortage(order, lineId, skuId, actions);
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset disabled={actions.busy || uncertain} className="grid gap-3 sm:grid-cols-2">
        {order.status === ORDER_STATUS.PICKING && (
          <TextField
            label="Số lượng thiếu thực tế"
            type="number"
            min="0.0001"
            step="0.0001"
            required
            value={missingQuantity}
            onValueChange={setMissingQuantity}
          />
        )}
        <SelectField
          label="Phương án thiếu hàng"
          value={action}
          onValueChange={(v) => {
            if (
              v === SHORTAGE_ACTION.SHORT_SHIP ||
              v === SHORTAGE_ACTION.SUBSTITUTION ||
              v === SHORTAGE_ACTION.BACKORDER
            )
              setAction(v);
          }}
          options={[
            { value: SHORTAGE_ACTION.SHORT_SHIP, label: 'Giao phần có sẵn (hủy phần còn thiếu)' },
            ...(substitutionAllowed
              ? [{ value: SHORTAGE_ACTION.SUBSTITUTION, label: 'Đổi mặt hàng' }]
              : []),
            {
              value: SHORTAGE_ACTION.BACKORDER,
              label: 'Giao thiếu (còn nợ hàng) — tạo đơn giao sau',
            },
          ]}
        />
        {action === SHORTAGE_ACTION.SUBSTITUTION && (
          <SelectField
            label="Mặt hàng thay thế"
            required
            value={substitute}
            onValueChange={setSubstitute}
            options={skus
              .filter((s) => s.id !== skuId)
              .map((s) => ({ value: String(s.id), label: `${s.skuCode} · ${s.name}` }))}
          />
        )}
        {action === SHORTAGE_ACTION.SUBSTITUTION && (
          <>
            <TextField
              label="Hệ số tương đương"
              type="number"
              min="0.000001"
              step="0.000001"
              required
              value={equivalentFactor}
              onValueChange={setEquivalentFactor}
            />
            <TextField
              label="Lý do thay thế"
              maxLength={2000}
              required
              value={substitutionReason}
              onValueChange={setSubstitutionReason}
            />
            <TextField
              label="Xác nhận khách hàng (mã/ghi chú)"
              maxLength={2000}
              required
              value={customerConfirmation}
              onValueChange={setCustomerConfirmation}
            />
            <TextField
              label="Thời điểm khách xác nhận"
              type="datetime-local"
              futureOnly={false}
              required
              value={customerConfirmedAt}
              onValueChange={setCustomerConfirmedAt}
            />
            <p className="text-xs text-muted-foreground sm:col-span-2">
              1 đơn vị cơ sở hàng thay thế tương đương {equivalentFactor || '…'} đơn vị hàng gốc.
              Giá kế thừa theo hệ số. Quản lý kho xác nhận; thỏa thuận được lưu cố định.
            </p>
          </>
        )}
        <TextField label="Lý do xử lý" maxLength={2000} value={note} onValueChange={setNote} />
      </fieldset>
      <Button
        variant="outline"
        disabled={actions.busy || (action === SHORTAGE_ACTION.SUBSTITUTION && !substitute)}
        type="submit"
      >
        {uncertain ? 'Gửi lại cùng yêu cầu để xác minh' : 'Áp dụng phương án'}
      </Button>
    </form>
  );
}
