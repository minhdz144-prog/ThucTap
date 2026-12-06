'use client';
import { useMovementLots } from '../hooks/use-movement-lots';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/fields';

export function MovementLotSelect({
  warehouseId,
  skuId,
  locationId,
  value,
  currentLotNo,
  required,
  disabled,
  onValueChange,
}: {
  warehouseId: number;
  skuId: string;
  locationId: string;
  value: string;
  currentLotNo: string;
  required: boolean;
  disabled: boolean;
  onValueChange: (lotId: string, lotNo: string) => void;
}) {
  const { enabled, resource, options, placeholder, selectLot } = useMovementLots({
    warehouseId,
    skuId,
    locationId,
    value,
    currentLotNo,
    required,
    onValueChange,
  });

  return (
    <div className="min-w-0">
      <SelectField
        label="Mã lô"
        required={required}
        value={value}
        placeholder={placeholder}
        disabled={disabled || !enabled || resource.loading || options.length === 0}
        options={options}
        onValueChange={selectLot}
      />
      {resource.error && (
        <div className="mt-1 flex items-center gap-2 text-xs text-red-700" role="alert">
          <span>{resource.error}</span>
          <Button
            type="button"
            variant="ghost"
            className="h-auto px-1 py-0 text-xs"
            onClick={resource.reload}
          >
            Thử lại
          </Button>
        </div>
      )}
    </div>
  );
}
