'use client';

import { MODULE_FILTER, MODULE_FILTERS } from '@/constants';

import { Card } from '@/components/ui/card';
import { FilterBar } from '@/components/common/filter-bar';
import { PermissionModuleList } from '@/features/users/components/permission-module-list';
import { RoleOverview } from '@/features/users/components/role-overview';
import { RolePermissionsLoading } from '@/features/users/components/role-permissions-loading';
import { usePermissionFilters } from '@/features/users/hooks/use-permission-filters';
import { useRolePermissions } from '@/features/users/hooks/use-users-forms';
import type { Permission, Role } from '@/features/users/types/user-management.types';
import {
  filterPermissionModules,
  groupPermissionsByModule,
  parseModuleFilter,
} from '@/features/users/utils/permission-modules';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export function RolePermissions({
  roles,
  permissions,
  selectedCode,
  onSelectRole,
  onEditRole,
  canUpdate,
  loading,
}: {
  roles: Role[];
  permissions: Permission[];
  selectedCode: string;
  onSelectRole: (code: string) => void;
  onEditRole: (role: Role) => void;
  canUpdate: boolean;
  loading: boolean;
}) {
  const { selectedRole } = useRolePermissions(roles, selectedCode);
  const { query, filter, setQuery, setFilter, reset } = usePermissionFilters();
  const { t } = useTranslation();
  const groups = useMemo(
    () =>
      groupPermissionsByModule(
        [...permissions, ...(selectedRole?.permissions ?? [])],
        selectedRole?.permissions.map((permission) => permission.code) ?? []
      )
        .filter((group) => group.grantedCount > 0)
        .map((group) => ({ ...group, actions: group.actions.filter((action) => action.granted) })),
    [permissions, selectedRole]
  );
  const filtered = filterPermissionModules(groups, query, filter);
  const permissionCount = groups.reduce((total, group) => total + group.grantedCount, 0);
  const moduleCount = groups.length;

  if (loading) return <RolePermissionsLoading />;
  if (!selectedRole) {
    return (
      <Card surface="theme" className="p-4 text-center">
        <h2 className="font-semibold text-foreground">{t('Chưa có vai trò')}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t('Tạo vai trò để bắt đầu quản lý quyền truy cập.')}
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <RoleOverview
        role={selectedRole}
        roles={roles}
        permissionCount={permissionCount}
        moduleCount={moduleCount}
        onSelectRole={onSelectRole}
        onEditRole={onEditRole}
        canUpdate={canUpdate}
      />
      <section aria-label={t('Quyền truy cập')} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">{t('Quyền truy cập')}</h2>
          <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
            {filtered.length} / {groups.length} {t('module')}
          </p>
        </div>
        <FilterBar
          query={query}
          onQueryChange={setQuery}
          placeholder="Tìm module hoặc quyền…"
          searchLabel="Tìm module hoặc quyền"
          selects={[
            {
              label: 'Lọc module theo quyền được cấp',
              value: filter,
              options: MODULE_FILTERS.filter((option) => option.value !== MODULE_FILTER.NONE),
              onChange: (value) => setFilter(parseModuleFilter(value)),
            },
          ]}
          resultCount={filtered.length}
          onClear={reset}
        />
        {groups.length === 0 ? (
          <Card
            role="status"
            as="p"
            surface="theme"
            className="px-4 py-3 text-sm text-muted-foreground"
          >
            {t('Vai trò này chưa được cấp quyền. Chỉnh sửa vai trò để chọn quyền truy cập.')}
          </Card>
        ) : filtered.length > 0 ? (
          <PermissionModuleList
            key={`${selectedRole.id}:${query}:${filter}`}
            groups={filtered}
            expandMatches={Boolean(query.trim())}
          />
        ) : (
          <Card surface="theme" className="p-4 text-center" role="status">
            <h3 className="font-semibold text-foreground">{t('Không tìm thấy module phù hợp')}</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {t('Thử từ khóa khác hoặc xóa bộ lọc để xem tất cả module.')}
            </p>
          </Card>
        )}
      </section>
    </div>
  );
}
