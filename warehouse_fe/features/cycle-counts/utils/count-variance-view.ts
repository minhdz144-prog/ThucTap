import { quantityString, scaledQuantity } from '@/features/warehouse-workflows/utils/quantity';

export function countVarianceView(counted: string, system: string) {
  try {
    if (!counted.trim()) return { text: '—', className: 'text-muted-foreground' };
    const difference = scaledQuantity(counted) - scaledQuantity(system);
    const amount = quantityString(difference);
    return difference < BigInt(0)
      ? { text: `${amount} · Thiếu`, className: 'font-semibold text-red-700' }
      : difference > BigInt(0)
        ? { text: `+${amount} · Dư`, className: 'font-semibold text-green-800' }
        : { text: '0 · Khớp', className: 'text-muted-foreground' };
  } catch {
    return { text: 'Số lượng chưa hợp lệ', className: 'text-red-700' };
  }
}
