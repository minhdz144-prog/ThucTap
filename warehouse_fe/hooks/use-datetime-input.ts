import type { ChangeEvent, FocusEvent } from 'react';
import { futureDateTimeMinimum } from '@/lib/date-time';
import type { DatePickerOptions } from '@/lib/date-picker';
import type { DateTimeInputProps } from '@/types/datetime-input';

export function useDateTimeInput(options: DateTimeInputProps) {
  const {
    type = 'datetime-local',
    futureOnly = false,
    min,
    onFocus,
    onChange,
    onValueChange,
    ...props
  } = options;
  const rangeMinimum = () => {
    const now = futureOnly ? futureDateTimeMinimum(type) : undefined;
    return now && (!min || String(min) < now) ? now : min;
  };
  const minimum = rangeMinimum();
  const picker: DatePickerOptions | undefined =
    futureOnly && type !== 'time' && onValueChange
      ? {
          type,
          value: String(props.value ?? ''),
          minimum: String(minimum),
          maximum: props.max == null ? undefined : String(props.max),
          disabled: props.disabled,
          onValueChange,
        }
      : undefined;
  return {
    picker,
    input: {
      ...props,
      type,
      min: minimum,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        onChange?.(event);
        onValueChange?.(event.target.value);
      },
      onFocus: (event: FocusEvent<HTMLInputElement>) => {
        // A form left open across midnight must use the new minimum on focus.
        if (futureOnly) event.currentTarget.min = String(rangeMinimum());
        onFocus?.(event);
      },
    },
  };
}
