import { navGroups } from '@/constants/navigation';

export function matchesNavRoute(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getAccessibleNavGroups(canAccess: (href: string) => boolean) {
  return navGroups
    .map((group) => ({
      ...group,
      // Permission filtering should not turn a group into a misleading direct link.
      expandable: group.items.length > 1,
      items: group.items.filter((item) => canAccess(item.href)),
    }))
    .filter((group) => group.items.length > 0);
}
