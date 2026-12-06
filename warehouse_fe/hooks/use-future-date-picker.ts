'use client';
import { useState } from 'react';
import { futureDateTimeMinimum } from '@/lib/date-time';
import {
  calendarMonth,
  calendarView,
  clampCalendarValue,
  type DatePickerOptions,
} from '@/lib/date-picker';

export function useFutureDatePicker(options: DatePickerOptions) {
  const { type, value, minimum, maximum, onValueChange } = options;
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => calendarMonth(value, minimum, maximum));
  // Bounds can change while the popup is open, including crossing midnight.
  const lower = futureDateTimeMinimum(type);
  const effectiveMinimum = lower > minimum ? lower : minimum;
  const visibleMonth = calendarMonth(
    `${month}-01${type === 'date' ? '' : 'T00:00'}`,
    effectiveMinimum,
    maximum
  );
  const view = calendarView(visibleMonth, value, effectiveMinimum, maximum);
  const commit = (next: string) => {
    const bounded = clampCalendarValue(next, effectiveMinimum, maximum);
    if (bounded) onValueChange(bounded);
  };
  return {
    ...view,
    open,
    setOpen: (next: boolean) => {
      if (next) setMonth(calendarMonth(value, effectiveMinimum, maximum));
      setOpen(next);
    },
    changeMonth: (delta: number) => setMonth(view.shiftMonth(delta)),
    choose: (date: string) => {
      const time =
        view.timeValue ||
        (date === effectiveMinimum.slice(0, 10) ? effectiveMinimum.slice(11, 16) : '09:00');
      commit(type === 'date' ? date : `${date}T${time}`);
      if (type === 'date') setOpen(false);
    },
    chooseToday: () => commit(effectiveMinimum),
    changeTime: (time: string) => {
      if (view.dateValue && time) commit(`${view.dateValue}T${time}`);
    },
  };
}
