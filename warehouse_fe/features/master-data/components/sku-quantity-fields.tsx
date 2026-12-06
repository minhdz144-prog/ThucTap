'use client';
import { useSkuQuantityPreview } from '../hooks/use-sku-quantity-preview';
import { SelectField, TextField } from '@/components/ui/fields';
import { getWmsErrorMessage } from '@/lib/api-error';
import type { Sku } from '../types/master-data.types';

export function SkuQuantityFields({
  sku,
  uomId,
  quantity,
  disabled,
  onUnitChange,
  onQuantityChange,
}: {
  sku?: Sku;
  uomId: string;
  quantity: string;
  disabled?: boolean;
  onUnitChange: (id: string, label: string) => void;
  onQuantityChange: (value: string) => void;
}) {
  const { units, selected, preview } = useSkuQuantityPreview({ sku, uomId, quantity });

  return (
    <div className="min-w-0 space-y-1">
      <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3">
        <SelectField
          label="Đơn vị"
          required
          disabled={disabled || !sku}
          value={selected ? String(selected.uomId) : uomId}
          placeholder="Chọn đơn vị"
          options={units.map((unit) => ({
            value: String(unit.uomId),
            label: `${unit.code} · ${unit.name}${unit.isBase ? ' (cơ sở)' : ''}`,
          }))}
          onValueChange={(id) =>
            onUnitChange(id, units.find((unit) => String(unit.uomId) === id)?.code ?? '')
          }
        />
        <TextField
          label={`Số lượng${selected ? ` (${selected.code})` : ''}`}
          required
          type="number"
          min="0.0001"
          step="0.0001"
          inputMode="decimal"
          disabled={disabled || !sku}
          value={quantity}
          onValueChange={onQuantityChange}
        />
      </div>
      <p role={preview.error ? 'alert' : 'status'} className="text-xs text-muted-foreground">
        {preview.error
          ? getWmsErrorMessage(preview.error)
          : preview.isFetching
            ? 'Đang quy đổi…'
            : preview.data
              ? `${quantity} ${preview.data.fromUomCode} = ${preview.data.convertedQuantity} ${preview.data.toUomCode} cơ sở`
              : sku && units.length === 0
                ? 'SKU chưa có đơn vị cố định hoạt động. Kiểm tra cấu hình SKU.'
                : 'Số lượng tồn kho được quản lý theo đơn vị cơ sở.'}
      </p>
    </div>
  );
}
