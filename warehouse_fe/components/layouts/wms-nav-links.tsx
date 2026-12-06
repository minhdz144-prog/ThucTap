'use client';

import { Button } from '@/components/ui/button';
import { GroupMenu } from '@/components/layouts/wms-group-menu';
import { getAccessibleNavGroups, matchesNavRoute } from '@/lib/navigation';
import { useWmsSession } from '@/features/auth/context/session-context';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

export function NavLinks({
  onNavigate,
  compact = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const pathname = usePathname();
  const { canAccess } = useWmsSession();
  const { t } = useTranslation();
  const idPrefix = useId();
  const groups = getAccessibleNavGroups(canAccess);
  const activeGroup = groups.find((group) =>
    group.items.some((item) => matchesNavRoute(pathname, item.href))
  );
  const [disclosure, setDisclosure] = useState<{ pathname: string; groupId: string | null } | null>(
    null
  );
  const openGroupId = disclosure?.pathname === pathname ? disclosure.groupId : activeGroup?.id;
  return (
    <nav aria-label={t('Điều hướng chính')} className="space-y-1">
      {groups.map((group) => {
        const selected = group.items.find((item) => matchesNavRoute(pathname, item.href));
        const active = Boolean(selected);
        const expanded = openGroupId === group.id;
        const panelId = `${idPrefix}-${group.id}`;
        const className = cn(
          'flex min-h-11 xl:min-h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium transition-colors',
          compact && 'justify-center px-0',
          active
            ? 'bg-[#E7F4ED] text-[#21744F]'
            : 'text-[#647068] hover:bg-[#F2F6F4] hover:text-[#26332B]'
        );
        const label = (
          <>
            <group.icon aria-hidden="true" className="size-[19px] shrink-0" strokeWidth={1.8} />
            <span className={cn('min-w-0 flex-1', compact && 'sr-only')}>{t(group.label)}</span>
          </>
        );
        if (!group.expandable) {
          return (
            <Link
              key={group.id}
              href={group.items[0].href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              title={compact ? t(group.label) : undefined}
              className={className}
            >
              {label}
            </Link>
          );
        }
        if (compact) {
          return (
            <GroupMenu key={group.id} group={group} selectedHref={selected?.href}>
              <Button variant="plain" title={t(group.label)} className={className}>
                {label}
              </Button>
            </GroupMenu>
          );
        }
        return (
          <div key={group.id}>
            <Button
              variant="plain"
              className={className}
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setDisclosure({ pathname, groupId: expanded ? null : group.id })}
            >
              {label}
              <ChevronDown
                aria-hidden="true"
                className={cn('size-4 shrink-0 transition-transform', expanded && 'rotate-180')}
              />
            </Button>
            <div id={panelId} hidden={!expanded}>
              <ul className="ml-6 mt-1 space-y-1 border-l border-[#DDE3DF] pl-3">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={selected?.href === item.href ? 'page' : undefined}
                      className={cn(
                        'flex min-h-10 xl:min-h-8 items-center rounded-lg px-3 text-sm transition-colors',
                        selected?.href === item.href
                          ? 'bg-[#E7F4ED] font-semibold text-[#21744F]'
                          : 'text-[#647068] hover:bg-[#F2F6F4] hover:text-[#26332B]'
                      )}
                    >
                      {t(item.tabLabel ?? item.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
    </nav>
  );
}
