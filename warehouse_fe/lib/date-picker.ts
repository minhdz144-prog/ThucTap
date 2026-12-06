import { localDateTimeMinimum } from './date-time';
export type CalendarInputType = 'date' | 'datetime-local';
export interface DatePickerOptions {
  type: CalendarInputType;
  value: string;
  minimum: string;
  maximum?: string;
  disabled?: boolean;
  onValueChange: (value: string) => void;
}
export function clampCalendarValue(value: string, minimum: string, maximum?: string) {
  if (maximum && maximum < minimum) return undefined;
  return maximum && value > maximum ? maximum : value < minimum ? minimum : value;
}
export function calendarMonth(value: string, minimum: string, maximum?: string) {
  return (clampCalendarValue(value || minimum, minimum, maximum) ?? minimum).slice(0, 7);
}
export function calendarView(month: string, value: string, minimum: string, maximum?: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  const first = minimum.slice(0, 10);
  const last = maximum?.slice(0, 10);
  const offset = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7;
  const days = Array.from({ length: new Date(year, monthNumber, 0).getDate() }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`;
    return {
      date,
      label: i + 1,
      visible: date >= first && (!last || date <= last),
      selected: date === value.slice(0, 10),
    };
  });
  const dateValue = value.slice(0, 10);
  return {
    year,
    monthNumber,
    days,
    offset,
    dateValue,
    timeValue: value.slice(11, 16),
    previousDisabled: month <= minimum.slice(0, 7),
    nextDisabled: Boolean(maximum && month >= maximum.slice(0, 7)),
    todayDisabled: Boolean(last && first > last),
    timeMinimum: dateValue === first ? minimum.slice(11, 16) : undefined,
    timeMaximum: dateValue === last ? maximum?.slice(11, 16) : undefined,
    shiftMonth: (delta: number) =>
      localDateTimeMinimum('date', new Date(year, monthNumber - 1 + delta, 1)).slice(0, 7),
  };
}
