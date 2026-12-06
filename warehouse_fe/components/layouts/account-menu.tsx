'use client';

import { ROLE_LABELS } from '@/constants';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useWmsSession } from '@/features/auth/context/session-context';

import { useLogout } from '@/features/auth/hooks/use-logout';
import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function AccountMenu() {
  const { user } = useWmsSession();
  const { handleLogout, loggingOut } = useLogout();
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="plain"
          aria-label={t('Tài khoản')}
          className="grid size-9 place-items-center rounded-full bg-[#D97742] text-xs font-bold text-white outline-none ring-[#21744F]/20 focus:ring-4"
        >
          {user.initials}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[300px] p-2">
        <div className="flex items-center gap-3 px-2 py-2">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#D97742] text-sm font-bold text-white">
            {user.initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#26332B]">{user.name}</p>
            <p className="truncate text-xs text-[#7C8880]">{user.email}</p>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="font-normal text-[#647068]">
          {t(user.roleLabel ?? ROLE_LABELS[user.role])} · {t(user.warehouse)}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          variant="destructive"
          className="px-2 py-2"
        >
          <LogOut className="size-4" /> {t(loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
