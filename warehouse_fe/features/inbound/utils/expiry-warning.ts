import { type ExpiryWarning, DATE_CONSTANTS, EXPIRY_WARNING } from '@/constants';

export function getExpiryWarning(
  value: string,
  now = new Date()
): { type: ExpiryWarning; text: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const expiry = Date.UTC(year, month - 1, day);
  const parsed = new Date(expiry);
  if (parsed.toISOString().slice(0, 10) !== value) return null;
  // Compare calendar days in the user's local timezone, without DST/hour rounding.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = (expiry - today) / DATE_CONSTANTS.MILLISECONDS_PER_DAY;
  if (days < 0)
    return {
      type: EXPIRY_WARNING.EXPIRED,
      text: 'Cảnh báo: Nông sản đã quá hạn sử dụng. Cần kiểm tra QC trước khi đưa vào sử dụng.',
    };
  if (days <= DATE_CONSTANTS.NEAR_EXPIRY_DAYS)
    return {
      type: EXPIRY_WARNING.NEAR,
      text: `Cảnh báo: Nông sản cận hạn dùng (còn ${days} ngày).`,
    };
  return null;
}
