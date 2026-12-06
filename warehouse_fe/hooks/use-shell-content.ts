'use client';

import { navItems } from '@/constants';
import { getAccessibleNavGroups, matchesNavRoute } from '@/lib/navigation';

import { useWmsSession } from '@/features/auth/context/session-context';
import { useLogout } from '@/features/auth/hooks/use-logout';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export function useShellContent() {
  const pathname = usePathname();
  const router = useRouter();
  const session = useWmsSession();
  const logout = useLogout();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const navigationGroups = getAccessibleNavGroups(session.canAccess);
  const currentGroup = navigationGroups.find((group) =>
    group.items.some((item) => matchesNavRoute(pathname, item.href))
  );
  const mobileItems = navigationGroups.slice(0, 4).map((group) => ({
    ...group,
    href:
      group.items.find((item) => matchesNavRoute(pathname, item.href))?.href ?? group.items[0].href,
    active: group.id === currentGroup?.id,
  }));
  const currentItem = navItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const canViewCurrentRoute = !currentItem || session.canAccess(currentItem.href);
  const firstAllowedRoute = navItems.find((item) => session.canAccess(item.href))?.href;

  useEffect(() => {
    if (!canViewCurrentRoute && firstAllowedRoute) router.replace(firstAllowedRoute);
  }, [canViewCurrentRoute, firstAllowedRoute, router]);

  return {
    ...session,
    ...logout,
    pathname,
    mobileMenuOpen,
    setMobileMenuOpen,
    notificationsOpen,
    setNotificationsOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileItems,
    currentGroup,
    currentItem,
    canViewCurrentRoute,
    firstAllowedRoute,
  };
}
