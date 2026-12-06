'use client';

import { PERMISSION, ROLE_LABELS, ROLE_SHORT_LABELS } from '@/constants';

import { Button, IconButton } from '@/components/ui/button';
import { ExpiryNotifications } from '@/features/reports/components/expiry-notifications';
import { AuthBoundary } from '@/features/auth/auth-boundary';
import { LanguageSwitcher } from '@/features/i18n/language-switcher';
import { WmsSessionProvider } from '@/features/auth/context/session-context';

import { useShellContent } from '@/hooks/use-shell-content';
import { cn } from '@/lib/utils';
import { LogOut, Menu } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import Link from 'next/link';
import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { AccountMenu } from '@/components/layouts/account-menu';
import { WarehouseSelector } from '@/components/layouts/warehouse-selector';
import { Logo } from '@/components/layouts/wms-logo';
import { GroupMenu } from '@/components/layouts/wms-group-menu';
import { NavLinks } from '@/components/layouts/wms-nav-links';

function ShellContent({ children }: { children: ReactNode }) {
  const {
    user,
    can,
    warehouses,
    workingWarehouse,
    setWorkingWarehouse,
    handleLogout,
    loggingOut,
    pathname,
    mobileMenuOpen,
    setMobileMenuOpen,
    notificationsOpen,
    setNotificationsOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileItems,
    currentItem,
    canViewCurrentRoute,
    firstAllowedRoute,
  } = useShellContent();
  const { t } = useTranslation();
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);

  if (!firstAllowedRoute) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#F7F9F8] p-6 text-center">
        <div>
          <h1 className="text-lg font-semibold">Tài khoản chưa được cấp quyền truy cập</h1>
          <p className="mt-2 text-sm text-[#647068]">
            Vui lòng liên hệ quản trị viên để được cấp quyền.
          </p>
          {warehouses.length > 1 && (
            <div className="mt-5 flex justify-center">
              <WarehouseSelector
                value={workingWarehouse}
                options={warehouses}
                onValueChange={setWorkingWarehouse}
              />
            </div>
          )}
          <Button
            variant="link"
            className="mt-5"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
          >
            Đăng xuất
          </Button>
        </div>
      </main>
    );
  }
  if (!canViewCurrentRoute) return null;

  return (
    <div className="min-h-dvh bg-[#F7F9F8] text-[#1F2923]">
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center border-b border-[#E1E6E3] bg-white xl:h-16">
        <div
          className={cn(
            'flex h-full w-full items-center justify-between gap-2 px-4 transition-[width] duration-200 xl:shrink-0 xl:border-r xl:border-[#E1E6E3] xl:px-4',
            sidebarCollapsed ? 'xl:w-24 xl:px-1' : 'xl:w-[248px]'
          )}
        >
          <Logo compact={sidebarCollapsed} />
          <div className="xl:hidden">
            <WarehouseSelector
              value={workingWarehouse}
              options={warehouses}
              onValueChange={setWorkingWarehouse}
              mobile
            />
          </div>
          <IconButton
            tone="neutral"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Menu"
            ref={mobileMenuButtonRef}
            className="size-10 xl:hidden"
          >
            <Menu className="size-5" />
          </IconButton>
          <IconButton
            tone="neutral"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            aria-label={sidebarCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
            className="hidden size-10 xl:grid"
          >
            <Menu className="size-5" />
          </IconButton>
        </div>
        <div className="hidden flex-1 items-center justify-end gap-2 px-4 xl:flex">
          <WarehouseSelector
            value={workingWarehouse}
            options={warehouses}
            onValueChange={setWorkingWarehouse}
          />
          <LanguageSwitcher />
          {can(PERMISSION.REPORT.READ) && (
            <ExpiryNotifications open={notificationsOpen} onOpenChange={setNotificationsOpen} />
          )}
          <AccountMenu />
        </div>
      </header>

      <aside
        className={cn(
          'fixed bottom-0 left-0 top-16 z-30 hidden flex-col border-r border-[#E1E6E3] bg-white transition-[width] duration-200 xl:flex',
          sidebarCollapsed ? 'w-24' : 'w-[248px]'
        )}
      >
        <div className={cn('flex-1 overflow-y-auto py-3', sidebarCollapsed ? 'px-2' : 'px-3')}>
          <NavLinks key={pathname} compact={sidebarCollapsed} />
        </div>
        <div className={cn('border-t border-[#E1E6E3]', sidebarCollapsed ? 'p-2' : 'p-3')}>
          <Button
            variant="plain"
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg text-left disabled:opacity-60',
              sidebarCollapsed && 'justify-center'
            )}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#D97742] text-xs font-bold text-white">
              {user.initials}
            </span>
            <span className={cn('min-w-0 flex-1', sidebarCollapsed && 'sr-only')}>
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block text-xs text-[#D97742]">
                {loggingOut
                  ? t('Đang đăng xuất…')
                  : t(user.roleShortLabel ?? ROLE_SHORT_LABELS[user.role])}
              </span>
            </span>
            <LogOut className={cn('size-4 text-[#8A958E]', sidebarCollapsed && 'hidden')} />
          </Button>
        </div>
      </aside>

      <main
        className={cn(
          'min-h-dvh px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-20 transition-[margin] duration-200 sm:px-4 xl:pb-5 xl:pt-20 xl:px-5',
          sidebarCollapsed ? 'xl:ml-24' : 'xl:ml-[248px]'
        )}
      >
        <div className="mx-auto min-w-0 max-w-[1600px]">{children}</div>
      </main>

      <nav
        aria-label={t('Điều hướng di động')}
        className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(68px+env(safe-area-inset-bottom))] grid-cols-4 border-t border-[#DDE3DF] bg-white px-1 pb-[max(4px,env(safe-area-inset-bottom))] xl:hidden"
      >
        {mobileItems.map((item) => {
          const className = cn(
            'flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] font-medium',
            item.active ? 'text-[#21744F]' : 'text-[#7C8880]'
          );
          const label = (
            <>
              <item.icon aria-hidden="true" className="size-[19px]" strokeWidth={1.8} />
              {t(item.shortLabel)}
            </>
          );
          return item.expandable ? (
            <GroupMenu
              key={item.id}
              group={item}
              selectedHref={item.active ? currentItem?.href : undefined}
              side="top"
            >
              <Button variant="plain" className={className} aria-label={t(item.label)}>
                {label}
              </Button>
            </GroupMenu>
          ) : (
            <Link
              key={item.id}
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={className}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DialogContent
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            mobileMenuButtonRef.current?.focus();
          }}
          className="inset-y-0 left-0 top-0 flex h-dvh max-h-dvh w-[86%] max-w-[340px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-0 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-none"
        >
          <DialogTitle className="sr-only">Điều hướng chính</DialogTitle>
          <div className="mb-4 pr-10">
            <Logo />
          </div>
          <NavLinks key={pathname} onNavigate={() => setMobileMenuOpen(false)} />
          <LanguageSwitcher mobile />
          <div className="mt-4 border-t border-[#E1E6E3] pt-5">
            <p className="text-sm font-semibold">{user.name}</p>
            <p className="mt-1 text-xs text-[#D97742]">
              {t(user.roleLabel ?? ROLE_LABELS[user.role])}
            </p>
            <Button
              variant="outline"
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="mt-4 w-full text-[#A33A2B]"
            >
              <LogOut className="size-4" />
              {t(loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function WmsShell({ children }: { children: ReactNode }) {
  return (
    <AuthBoundary>
      <WmsSessionProvider>
        <ShellContent>{children}</ShellContent>
      </WmsSessionProvider>
    </AuthBoundary>
  );
}
