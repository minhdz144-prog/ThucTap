// Native date inputs use local calendar values, never UTC string slicing.
export function localDateTimeMinimum(type: 'date' | 'datetime-local' | 'time', now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return type === 'date' ? date : type === 'time' ? time : `${date}T${time}`;
}
export function isFutureDateTime(value: string, now = new Date()) {
  return (
    !value ||
    (Number.isFinite(new Date(value).getTime()) &&
      new Date(value).getTime() >= Math.floor(now.getTime() / 60000) * 60000)
  );
}

// Datetime controls use minutes; round up so the selectable minimum is not
// already in the past when the backend validates the exact timestamp.
export function futureDateTimeMinimum(type: 'date' | 'datetime-local' | 'time', now = new Date()) {
  return localDateTimeMinimum(
    type,
    type === 'datetime-local' ? new Date((Math.floor(now.getTime() / 60000) + 1) * 60000) : now
  );
}
export function isFutureTimestamp(value: string, now = new Date()) {
  return (
    !value ||
    (Number.isFinite(new Date(value).getTime()) && new Date(value).getTime() > now.getTime())
  );
}
