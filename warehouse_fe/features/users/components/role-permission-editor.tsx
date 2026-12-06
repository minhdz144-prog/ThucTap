import { Card } from '@/components/ui/card';
import { MODULE_FILTER, MODULE_FILTERS, type ModuleFilter } from '@/constants';

import { FilterBar } from '@/components/common/filter-bar';
import { PermissionModuleList } from '@/features/users/components/permission-module-list';
import type { Permission } from '@/features/users/types/user-management.types';
import {
  filterPermissionModules,
  groupPermissionsByModule,
  parseModuleFilter,
} from '@/features/users/utils/permission-modules';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

export function RolePermissionEditor({
  permissions,
  permissionCodes,
  onTogglePermission,
  disabled,
}: {
  permissions: Permission[];
  permissionCodes: string[];
  onTogglePermission: (code: string) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ModuleFilter>(MODULE_FILTER.ALL);
  const groups = useMemo(
    () => groupPermissionsByModule(permissions, permissionCodes),
    [permissions, permissionCodes]
  );
  const filtered = filterPermissionModules(groups, query, filter);

  return (
    <div className="space-y-3">
      <FilterBar
        query={query}
        onQueryChange={setQuery}
        placeholder="Tìm module hoặc quyền…"
        searchLabel="Tìm module hoặc quyền"
        selects={[
          {
            label: 'Lọc module theo quyền được cấp',
            value: filter,
            options: MODULE_FILTERS,
            onChange: (value) => setFilter(parseModuleFilter(value)),
          },
        ]}
        resultCount={filtered.length}
        onClear={() => {
          setQuery('');
          setFilter(MODULE_FILTER.ALL);
        }}
      />
      {filtered.length > 0 ? (
        <PermissionModuleList
          key={`${query}:${filter}`}
          groups={filtered}
          expandMatches={Boolean(query.trim())}
          onTogglePermission={onTogglePermission}
          disabled={disabled}
        />
      ) : (
        <Card role="status" as="p" surface="theme" className="p-4 text-sm text-muted-foreground">
          {t(
            groups.length === 0
              ? 'Chưa có quyền khả dụng để gán.'
              : 'Không tìm thấy module phù hợp. Thử từ khóa khác hoặc xóa bộ lọc.'
          )}
        </Card>
      )}
    </div>
  );
}
