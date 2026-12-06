'use client';
import { useDateTimeInput } from '@/hooks/use-datetime-input';
import { FutureDatePicker } from './date-picker';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import type { DateTimeInputProps } from '@/types/datetime-input';
export type { DateTimeInputProps } from '@/types/datetime-input';

export function DateTimeInput(props: DateTimeInputProps) {
  const f = useDateTimeInput(props);
  const control = (
    <Input
      {...f.input}
      className={cn(
        f.picker && 'pr-11 [&::-webkit-calendar-picker-indicator]:hidden',
        f.input.className
      )}
    />
  );
  return f.picker ? (
    <div className="relative min-w-0">
      {control}
      <FutureDatePicker {...f.picker} />
    </div>
  ) : (
    control
  );
}
