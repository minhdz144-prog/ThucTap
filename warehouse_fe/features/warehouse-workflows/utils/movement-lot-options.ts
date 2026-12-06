import { LOCALE } from '@/constants';
export const quantityFormatter = new Intl.NumberFormat(LOCALE.VI, { maximumFractionDigits: 4 });
export function formatExpiry(value: string | null): string {
  if (!value) return 'không HSD';
  return `HSD ${value.slice(0, 10).split('-').reverse().join('/')}`;
}
