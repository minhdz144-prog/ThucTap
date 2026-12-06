'use client';

import { STATUS_BADGE_TONES } from '@/constants';

import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

const badgeTones = {
  success: 'bg-[#E1F3E8] text-[#167341]',
  warning: 'bg-[#FFF2D7] text-[#915E13]',
  danger: 'bg-[#FCE7E5] text-[#A33A2B]',
  info: 'bg-[#E6F0FF] text-[#2668AF]',
  neutral: 'bg-[#F2F3F2] text-[#5F6D65]',
};
export function StatusBadge({
  status,
  className,
  tone,
}: {
  status: string;
  className?: string;
  tone?: keyof typeof badgeTones;
}) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'inline-flex max-w-full w-fit items-center rounded-full px-2 py-0.5 text-xs font-semibold whitespace-normal [overflow-wrap:anywhere]',
        tone ? badgeTones[tone] : (STATUS_BADGE_TONES[status] ?? badgeTones.neutral),
        className
      )}
    >
      {t(status)}
    </span>
  );
}
