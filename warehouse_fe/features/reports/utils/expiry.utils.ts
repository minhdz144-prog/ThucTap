import { EXPIRY_RISK } from '@/constants';
import type { ExpiryRisk } from '../types/report.types';
export const EXPIRY_OPTIONS: Array<{ value: ExpiryRisk; label: string }> = [
  { value: EXPIRY_RISK.ALL, label: 'Tất cả hạn dùng' },
  { value: EXPIRY_RISK.EXPIRING_3_DAYS, label: 'Sắp hết hạn: 0–3 ngày' },
  { value: EXPIRY_RISK.EXPIRING_7_DAYS, label: 'Sắp hết hạn: 4–7 ngày' },
  { value: EXPIRY_RISK.EXPIRED, label: 'Đã hết hạn' },
  { value: EXPIRY_RISK.SAFE, label: 'Còn trên 7 ngày / Không hạn dùng' },
];
export function parseExpiryRisk(value: string | string[] | undefined): ExpiryRisk {
  return typeof value === 'string' && EXPIRY_OPTIONS.some((o) => o.value === value)
    ? (value as ExpiryRisk)
    : EXPIRY_RISK.ALL;
}

export function expiryBadge(days: number | null | undefined) {
  if (days == null) return { status: 'Không hạn dùng', tone: 'neutral' as const };
  if (days < 0) return { status: `Quá hạn ${Math.abs(days)} ngày`, tone: 'danger' as const };
  if (days === 0) return { status: 'Hết hạn hôm nay', tone: 'warning' as const };
  return {
    status: `Còn ${days} ngày`,
    tone: days <= 7 ? ('warning' as const) : ('success' as const),
  };
}
