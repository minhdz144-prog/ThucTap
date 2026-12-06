'use client';

import { TextField } from '@/components/ui/fields';
import type { WarehouseForm } from '@/features/locations/schemas/warehouse-location';
import type { Dispatch, SetStateAction } from 'react';

export function WarehouseFields({
  value,
  onChange,
  editing = false,
}: {
  value: WarehouseForm;
  onChange: Dispatch<SetStateAction<WarehouseForm>>;
  editing?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField
        label="Mã kho"
        required={!editing}
        value={value.code}
        disabled={editing}
        className="disabled:bg-[#F3F5F4] disabled:text-[#879189]"
        onValueChange={(code) => onChange((current) => ({ ...current, code }))}
      />
      <TextField
        label="Tên kho"
        required
        value={value.name}
        onValueChange={(name) => onChange((current) => ({ ...current, name }))}
      />
      <div className="sm:col-span-2">
        <TextField
          label="Địa chỉ"
          value={value.address}
          onValueChange={(address) => onChange((current) => ({ ...current, address }))}
        />
      </div>
    </div>
  );
}
