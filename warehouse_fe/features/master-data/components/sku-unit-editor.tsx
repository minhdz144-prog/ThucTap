'use client';

import { LineItemsSection } from '@/components/common/line-items-section';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';
import { CheckboxField, SelectField, TextField } from '@/components/ui/fields';
import type { SkuForm } from '../schemas/master-data';
import type { Uom } from '../types/master-data.types';

export function SkuUnitEditor({
  units,
  baseUomId,
  uoms,
  disabled,
  persistedUnitIds = [],
  onChange,
  fieldKeys,
  onAdd,
  onRemove,
  onUpdate,
  fieldError,
  error,
}: {
  units: SkuForm['units'];
  baseUomId: string;
  uoms: Uom[];
  disabled: boolean;
  persistedUnitIds?: number[];
  onChange: (units: SkuForm['units']) => void;
  fieldKeys?: string[];
  onAdd?: () => void;
  onRemove?: (index: number) => void;
  onUpdate?: (index: number, patch: Partial<SkuForm['units'][number]>) => void;
  fieldError?: (index: number, key: 'uomId' | 'factorToBase') => string | undefined;
  error?: string;
}) {
  const base = uoms.find((unit) => String(unit.id) === baseUomId);
  function update(index: number, patch: Partial<SkuForm['units'][number]>) {
    if (onUpdate) return onUpdate(index, patch);
    onChange(units.map((unit, i) => (i === index ? { ...unit, ...patch } : unit)));
  }
  return (
    <fieldset disabled={disabled} className="mt-4">
      <LineItemsSection
        title="Đơn vị quy đổi"
        count={units.length}
        disabled={disabled || !base || units.length >= 50}
        onAdd={
          onAdd ?? (() => onChange([...units, { uomId: '', factorToBase: '', isActive: true }]))
        }
      >
        <p className="text-xs text-muted-foreground">
          Hệ số là số {base?.code ?? 'đơn vị cơ sở'} trong 1 đơn vị giao dịch. Ví dụ 1 BOX = 12 KG.
          Tên “Thùng 12kg” không thay thế hệ số. Đơn vị đã dùng trên chứng từ không được đổi hệ số.
        </p>
        {units.map((unit, index) => (
          <Card
            key={fieldKeys?.[index] ?? index}
            surface="muted"
            className="grid gap-3 p-3 sm:grid-cols-[1fr_1fr_auto]"
          >
            <SelectField
              label={`Đơn vị quy đổi ${index + 1}`}
              required
              validationError={fieldError?.(index, 'uomId')}
              value={unit.uomId}
              disabled={disabled || persistedUnitIds.includes(Number(unit.uomId))}
              placeholder="Chọn đơn vị"
              options={uoms
                .filter(
                  (uom) =>
                    String(uom.id) !== baseUomId && (uom.isActive || String(uom.id) === unit.uomId)
                )
                .map((uom) => ({ value: String(uom.id), label: `${uom.name} (${uom.code})` }))}
              onValueChange={(uomId) => update(index, { uomId })}
            />
            <TextField
              label={`Hệ số về ${base?.code ?? 'cơ sở'}`}
              type="number"
              min="0.000001"
              step="0.000001"
              required
              value={unit.factorToBase}
              validationError={fieldError?.(index, 'factorToBase')}
              onValueChange={(factorToBase) => update(index, { factorToBase })}
            />
            <div className="self-end pb-2">
              <CheckboxField
                label="Hoạt động"
                checked={unit.isActive}
                onCheckedChange={(isActive) => update(index, { isActive })}
              />
              {!persistedUnitIds.includes(Number(unit.uomId)) && (
                <IconButton
                  type="button"
                  tone="danger"
                  aria-label={`Xóa đơn vị quy đổi ${index + 1}`}
                  disabled={disabled}
                  onClick={() =>
                    onRemove ? onRemove(index) : onChange(units.filter((_, i) => i !== index))
                  }
                >
                  <Trash2 className="size-4" />
                </IconButton>
              )}
            </div>
          </Card>
        ))}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </LineItemsSection>
    </fieldset>
  );
}
