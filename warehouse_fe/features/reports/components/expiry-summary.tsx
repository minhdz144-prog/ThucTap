import { StatCards } from '@/components/common/stat-card';
import type { InventoryReport } from '../types/report.types';
export function ExpirySummary({ summary }: { summary: InventoryReport['summary'] | undefined }) {
  return (
    <StatCards
      items={[
        {
          label: 'Sắp hết hạn: 0–3 ngày',
          value: summary ? String(summary.expiring3DaysCount) : '—',
          note: 'Bao gồm các lô hết hạn trong hôm nay',
          tone: 'orange',
        },
        {
          label: 'Sắp hết hạn: 4–7 ngày',
          value: summary ? String(summary.expiring7DaysCount) : '—',
          note: 'Lô còn tồn dương trong phạm vi lọc',
          tone: 'orange',
        },
        {
          label: 'Đã hết hạn',
          value: summary ? String(summary.expiredCount) : '—',
          note: 'Số lô duy nhất, không cộng lặp theo ô kệ',
          tone: 'orange',
        },
      ]}
    />
  );
}
