'use client';

import { SelectField, type SelectFieldProps } from '@/components/ui/fields';
import { LocationPath } from './location-path';

/** Keep the full bin path visible even when the select trigger is narrow. */
export function LocationSelectField(props: SelectFieldProps) {
  const selected = props.options.find((option) => option.value === props.value);
  return (
    <div className="min-w-0">
      <SelectField {...props} />
      {selected && <LocationPath path={selected.label} className="mt-2" />}
    </div>
  );
}
