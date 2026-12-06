import { EXPIRY_STATUS, type ExpiryStatus } from '@/constants';

export function getInventoryExpiryStatus(value: string | null, now = new Date()): ExpiryStatus {
  if (!value) return EXPIRY_STATUS.UNTRACKED;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  const today = `${part('year')}-${part('month')}-${part('day')}`;
  const warning = new Date(`${today}T00:00:00Z`);
  warning.setUTCDate(warning.getUTCDate() + 7);
  const expiry = value.slice(0, 10);
  return expiry < today
    ? EXPIRY_STATUS.EXPIRED
    : expiry <= warning.toISOString().slice(0, 10)
      ? EXPIRY_STATUS.NEAR
      : EXPIRY_STATUS.VALID;
}
