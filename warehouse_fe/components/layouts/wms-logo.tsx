'use client';

import { ROUTES, navItems } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';

import { cn } from '@/lib/utils';
import { Warehouse } from 'lucide-react';
import Link from 'next/link';

export function Logo({ compact = false }: { compact?: boolean }) {
  const { canAccess } = useWmsSession();
  const home = navItems.find((item) => canAccess(item.href))?.href ?? ROUTES.DASHBOARD;
  return (
    <Link href={home} className="flex items-center gap-3" aria-label="Stockflow - Tổng quan">
      <span className="grid size-9 place-items-center rounded-lg bg-[#21744F] text-white">
        <Warehouse className="size-[19px]" strokeWidth={2} />
      </span>
      <span
        className={cn(
          'hidden text-[20px] font-bold tracking-[-0.04em] text-[#1F2923] sm:inline',
          compact && 'lg:hidden'
        )}
      >
        <span>stock</span>
        <span className="text-[#21744F]">flow</span>
      </span>
    </Link>
  );
}
