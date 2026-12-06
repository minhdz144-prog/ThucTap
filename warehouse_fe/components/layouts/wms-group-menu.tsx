'use client';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { NavGroup } from '@/types/navigation';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export function GroupMenu({
  group,
  selectedHref,
  side = 'right',
  children,
}: {
  group: NavGroup;
  selectedHref?: string;
  side?: 'right' | 'top';
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        side={side}
        align={side === 'top' ? 'center' : 'start'}
        collisionPadding={12}
        aria-label={t(group.label)}
        className="z-[60] w-64 max-w-[calc(100vw-1.5rem)] border border-[#DDE3DF] bg-white p-1"
      >
        <DropdownMenuLabel>{t(group.label)}</DropdownMenuLabel>
        {group.items.map((item) => (
          <DropdownMenuItem key={item.href} asChild>
            <Link
              href={item.href}
              aria-current={selectedHref === item.href ? 'page' : undefined}
              className={cn(
                'min-h-10 gap-2 rounded-md px-3 text-sm text-[#647068] focus:bg-[#E7F4ED] focus:text-[#21744F]',
                selectedHref === item.href && 'bg-[#E7F4ED] font-semibold text-[#21744F]'
              )}
            >
              <item.icon aria-hidden="true" className="size-4" strokeWidth={1.8} />
              {t(item.tabLabel ?? item.label)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
