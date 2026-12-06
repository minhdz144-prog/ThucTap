'use client';

import { LANGUAGE } from '@/constants';

import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  Archive,
  ArrowRightLeft,
  Boxes,
  CircleAlert,
  CircleCheck,
  CircleGauge,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Gauge,
  HardHat,
  ListTodo,
  LockKeyhole,
  MapPin,
  MapPinned,
  Package,
  PackageCheck,
  PackageMinus,
  PackagePlus,
  PackageSearch,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  TriangleAlert,
  Truck,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface StatCardItem {
  label: string;
  value: string;
  note?: string;
  tone?: 'green' | 'blue' | 'orange' | 'neutral';
}

const tones = {
  green: 'text-[#21744F]',
  blue: 'text-[#2563A8]',
  orange: 'text-[#D97742]',
  neutral: 'text-[#1F2923]',
};
const iconTones = {
  green: 'bg-[#E7F4ED] text-[#21744F]',
  blue: 'bg-[#E8F0FB] text-[#2563A8]',
  orange: 'bg-[#FFF0D4] text-[#D97742]',
  neutral: 'bg-[#EEF2EF] text-[#536158]',
};
const statIconRules = [
  { keyword: 'tồn khả dụng', icon: PackageCheck },
  { keyword: 'công việc chờ xử lý', icon: ListTodo },
  { keyword: 'cảnh báo hạn dùng', icon: TriangleAlert },
  { keyword: 'sắp hết hạn', icon: TriangleAlert },
  { keyword: 'đã hết hạn', icon: ShieldAlert },
  { keyword: 'chờ xử lý', icon: Clock3 },
  { keyword: 'đang lấy hàng', icon: PackageSearch },
  { keyword: 'đang đóng gói', icon: Package },
  { keyword: 'đã xuất kho', icon: Send },
  { keyword: 'tổng phiếu', icon: ClipboardList },
  { keyword: 'bản nháp', icon: ClipboardList },
  { keyword: 'đã xác nhận', icon: CircleCheck },
  { keyword: 'chờ xác nhận', icon: ClipboardCheck },
  { keyword: 'tổng lô', icon: Boxes },
  { keyword: 'còn hạn', icon: CircleCheck },
  { keyword: 'tổng vị trí', icon: MapPinned },
  { keyword: 'vị trí đầy', icon: CircleGauge },
  { keyword: 'khoá', icon: LockKeyhole },
  { keyword: 'công suất', icon: Gauge },
  { keyword: 'tổng giao dịch', icon: ArrowRightLeft },
  { keyword: 'tổng nhập', icon: PackagePlus },
  { keyword: 'tổng xuất', icon: PackageMinus },
  { keyword: 'điều chỉnh', icon: SlidersHorizontal },
  { keyword: 'tổng tài khoản', icon: Users },
  { keyword: 'đang hoạt động', icon: UserCheck },
  { keyword: 'quản lý', icon: UserCog },
  { keyword: 'thực hiện', icon: HardHat },
  { keyword: 'đang nhận', icon: Truck },
  { keyword: 'chờ', icon: CircleAlert },
  { keyword: 'phiếu', icon: ClipboardList },
  { keyword: 'đơn', icon: ClipboardList },
  { keyword: 'vị trí', icon: MapPin },
  { keyword: 'tồn', icon: Boxes },
  { keyword: 'lô', icon: Boxes },
];
const defaultStatIcon = { icon: Archive };

export function StatCard({ item, className }: { item: StatCardItem; className?: string }) {
  const { t } = useTranslation();
  const normalizedLabel = item.label.toLocaleLowerCase(LANGUAGE.VI);
  const statIcon =
    statIconRules.find(({ keyword }) => normalizedLabel.includes(keyword)) ?? defaultStatIcon;
  const tone = item.tone ?? 'neutral';
  return (
    <Card shadow="default" className={cn('min-w-0 px-3 py-2', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium leading-5 text-[#77827B] sm:text-sm">{t(item.label)}</p>
        <span
          className={cn(
            'hidden size-7 shrink-0 sm:grid place-items-center rounded-lg',
            iconTones[tone]
          )}
        >
          <statIcon.icon aria-hidden="true" className="size-4" strokeWidth={1.9} />
        </span>
      </div>
      <p
        className={cn(
          'mt-1 break-words text-xl font-bold leading-6 tracking-[-0.02em] sm:text-2xl',
          tones[tone]
        )}
      >
        {item.value}
      </p>
      {item.note && <p className="mt-1 text-xs text-[#8A958E]">{t(item.note)}</p>}
    </Card>
  );
}

export function StatCards({ items }: { items: StatCardItem[] }) {
  return (
    <div
      className={cn(
        'mb-3 grid gap-2',
        items.length === 1
          ? 'grid-cols-1'
          : items.length === 2
            ? 'grid-cols-2'
            : items.length >= 5
              ? 'grid-cols-2 lg:grid-cols-5'
              : items.length === 4
                ? 'grid-cols-2 md:grid-cols-4'
                : 'grid-cols-3'
      )}
    >
      {items.map((item) => (
        <StatCard key={item.label} item={item} />
      ))}
    </div>
  );
}
