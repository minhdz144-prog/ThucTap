'use client';
import type { AvailabilityHint } from '../types/availability.types';
import { Card } from '@/components/ui/card';
import { LineItemsSection } from '@/components/common/line-items-section';

import { IconButton } from '@/components/ui/button';
import { DateTimeInput } from '@/components/ui/datetime-input';
import { FormField } from '@/components/ui/form-field';
import { SelectField, TextField } from '@/components/ui/fields';
import type { Sku } from '@/features/master-data/types/master-data.types';
import { SkuQuantityFields } from '@/features/master-data/components/sku-quantity-fields';
import { useOutboundOrderFields } from '../hooks/use-outbound-order-fields';
import { Trash2 } from 'lucide-react';

import type { OutboundDraftLine } from '../types/outbound-draft.types';

interface OutboundOrderFormProps {
  section?: 'all' | 'customer' | 'products' | 'schedule';
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  deliveryDate: string;
  pickingDueAt: string;
  onPickingDueAtChange: (value: string) => void;
  minimumShelfLifeDays: string;
  onMinimumShelfLifeDaysChange: (value: string) => void;
  lines: OutboundDraftLine[];
  skus: Sku[];
  availabilityHints?: Record<number, AvailabilityHint>;
  onCustomerNameChange: (value: string) => void;
  onCustomerPhoneChange: (value: string) => void;
  onShippingAddressChange: (value: string) => void;
  onDeliveryDateChange: (value: string) => void;
  onAddLine: () => void;
  onUpdateLine: (key: number, patch: Partial<OutboundDraftLine>) => void;
  onRemoveLine: (key: number) => void;
}

export function OutboundOrderForm({
  section = 'all',
  customerName,
  customerPhone,
  shippingAddress,
  deliveryDate,
  pickingDueAt,
  onPickingDueAtChange,
  lines,
  skus,
  availabilityHints,
  onCustomerNameChange,
  onCustomerPhoneChange,
  onShippingAddressChange,
  onDeliveryDateChange,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: OutboundOrderFormProps) {
  const { rows, skuOptions, needsDeliveryDate, scheduleBounds, changeSku } = useOutboundOrderFields(
    skus,
    lines,
    onUpdateLine,
    deliveryDate,
    pickingDueAt
  );

  return (
    <section className="space-y-3">
      {section !== 'products' && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(section === 'all' || section === 'customer') && (
            <>
              <TextField
                label="Khách hàng"
                required
                value={customerName}
                onValueChange={onCustomerNameChange}
              />
              <TextField
                label="Điện thoại"
                type="tel"
                value={customerPhone}
                onValueChange={onCustomerPhoneChange}
              />
              <TextField
                label="Địa chỉ giao"
                required
                value={shippingAddress}
                onValueChange={onShippingAddressChange}
                labelClassName="sm:col-span-2"
              />
            </>
          )}
          {(section === 'all' || section === 'schedule') && (
            <>
              <FormField label="Hạn giao dự kiến" required={needsDeliveryDate}>
                <DateTimeInput
                  futureOnly
                  required={needsDeliveryDate}
                  min={scheduleBounds.deliveryMinimum}
                  aria-label="Hạn giao dự kiến"
                  value={deliveryDate}
                  onValueChange={onDeliveryDateChange}
                  className="mt-1.5"
                />
                {needsDeliveryDate && (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Dùng để chọn lô đủ hạn sử dụng khi giao hàng.
                  </span>
                )}
              </FormField>
              <FormField label="Hạn hoàn tất soạn hàng">
                <DateTimeInput
                  futureOnly
                  max={scheduleBounds.pickingMaximum}
                  disabled={scheduleBounds.pickingDisabled}
                  aria-label="Hạn hoàn tất soạn hàng"
                  value={pickingDueAt}
                  onValueChange={onPickingDueAtChange}
                />
              </FormField>
            </>
          )}
        </div>
      )}

      {(section === 'all' || section === 'products') && (
        <LineItemsSection title="Mặt hàng xuất" count={lines.length} onAdd={onAddLine}>
          {rows.map(({ line, sku }, index) => {
            return (
              <Card
                key={line.key}
                surface="muted"
                className="grid gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,0.8fr)]"
              >
                <SelectField
                  label="Mặt hàng"
                  required
                  value={line.skuId}
                  placeholder="Chọn mặt hàng"
                  onValueChange={(value) => changeSku(line, value)}
                  options={skuOptions}
                />
                <SkuQuantityFields
                  sku={sku}
                  uomId={line.uomId ? String(line.uomId) : ''}
                  quantity={line.quantity}
                  onUnitChange={(id, label) =>
                    onUpdateLine(line.key, { uomId: Number(id), uomLabel: label })
                  }
                  onQuantityChange={(quantity) => onUpdateLine(line.key, { quantity })}
                />
                {availabilityHints?.[line.key] && (
                  <div role="status" className="space-y-1 text-xs lg:col-span-3">
                    <p>{availabilityHints[line.key].text}</p>
                    {availabilityHints[line.key].warning && (
                      <p className="rounded bg-amber-50 p-2 text-amber-900">
                        {availabilityHints[line.key].warning}
                      </p>
                    )}
                  </div>
                )}
                <TextField
                  label="Đơn giá / đơn vị"
                  type="number"
                  min="0"
                  step="0.0001"
                  value={line.unitPrice}
                  onValueChange={(value) => onUpdateLine(line.key, { unitPrice: value })}
                />
                <TextField
                  label="Số ngày còn hạn tối thiểu khi nhận hàng"
                  type="number"
                  min="0"
                  max="365"
                  step="1"
                  placeholder="Để trống: 2 ngày"
                  value={line.minimumShelfLifeDays ?? ''}
                  onValueChange={(value) => onUpdateLine(line.key, { minimumShelfLifeDays: value })}
                />
                <p className="text-xs text-muted-foreground">
                  Từ 0 đến 365 ngày. Để trống là 2 ngày; 0 ngày vẫn yêu cầu hàng còn hạn khi nhận.
                </p>
                <IconButton
                  tone="danger"
                  type="button"
                  aria-label={`Xóa dòng ${index + 1}`}
                  disabled={lines.length === 1}
                  onClick={() => onRemoveLine(line.key)}
                  className="self-end"
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </Card>
            );
          })}
        </LineItemsSection>
      )}
    </section>
  );
}
