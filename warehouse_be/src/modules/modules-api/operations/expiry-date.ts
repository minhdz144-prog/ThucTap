import {
  BUSINESS_TIME,
  EXPIRY_WARNING_DAYS,
  ExpiryRiskFilter,
} from '../../../common/constant';

/** Calendar date in the warehouse business timezone; expiry columns are DATE. */
export function businessToday(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME.TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return new Date(
    `${part('year')}-${part('month')}-${part('day')}T00:00:00.000Z`,
  );
}
export function expiryDays(
  expiry: Date | null,
  now = new Date(),
): number | null {
  if (!expiry) return null;
  return Math.round(
    (Date.UTC(
      expiry.getUTCFullYear(),
      expiry.getUTCMonth(),
      expiry.getUTCDate(),
    ) -
      businessToday(now).getTime()) /
      BUSINESS_TIME.DAY_MS,
  );
}
export function expiryRisk(expiry: Date | null, now = new Date()) {
  const days = expiryDays(expiry, now);
  return days === null || days > EXPIRY_WARNING_DAYS.SOON
    ? ExpiryRiskFilter.SAFE
    : days < 0
      ? ExpiryRiskFilter.EXPIRED
      : days <= EXPIRY_WARNING_DAYS.URGENT
        ? ExpiryRiskFilter.EXPIRING_3_DAYS
        : ExpiryRiskFilter.EXPIRING_7_DAYS;
}
export const addCalendarDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * BUSINESS_TIME.DAY_MS);
