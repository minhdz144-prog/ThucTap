import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FilterSelect } from '@/components/ui/filter-select';
import type { Role } from '@/features/users/types/user-management.types';
import { cn } from '@/lib/utils';
import { Pencil, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface RoleOverviewProps {
  role: Role;
  roles: Role[];
  permissionCount: number;
  moduleCount: number;
  onSelectRole: (code: string) => void;
  onEditRole: (role: Role) => void;
  canUpdate: boolean;
}

export function RoleOverview({
  role,
  roles,
  permissionCount,
  moduleCount,
  onSelectRole,
  onEditRole,
  canUpdate,
}: RoleOverviewProps) {
  const { t } = useTranslation();
  return (
    <Card as="section" aria-label={t('Tổng quan vai trò')} surface="theme" className="p-4 sm:p-3">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheck aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="break-words text-lg font-semibold text-foreground">{role.name}</h2>
            <p className="mt-1 break-words text-sm text-muted-foreground">
              {role.description || t('Chưa có mô tả vai trò.')}
            </p>
          </div>
        </div>
        <div className="w-full shrink-0 sm:w-64">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
            {t('Chọn vai trò')}
          </span>
          <FilterSelect
            label="Chọn vai trò"
            value={role.code}
            options={roles.map((item) => ({ value: item.code, label: item.name }))}
            onChange={onSelectRole}
            icon={ShieldCheck}
            className="w-full min-w-0"
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <dl className="flex gap-3">
            <div>
              <dt className="text-xs text-muted-foreground">{t('Quyền được cấp')}</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
                {permissionCount}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('Module có quyền')}</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
                {moduleCount}
              </dd>
            </div>
          </dl>
          <span
            className={cn(
              'inline-flex items-center gap-2 text-xs font-medium',
              role.isActive ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'size-1.5 rounded-full',
                role.isActive ? 'bg-primary' : 'bg-muted-foreground'
              )}
            />
            {t(role.isActive ? 'Đang hoạt động' : 'Đã vô hiệu hóa')}
          </span>
        </div>
        {canUpdate && (
          <Button
            type="button"
            variant="outline"
            onClick={() => onEditRole(role)}
            className="inline-flex w-full items-center justify-center gap-2 bg-card text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-ring sm:w-auto"
          >
            <Pencil aria-hidden="true" className="size-4" /> {t('Chỉnh sửa vai trò')}
          </Button>
        )}
      </div>
    </Card>
  );
}
