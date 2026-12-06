import {
  LANGUAGE,
  type ModuleAccess,
  type ModuleFilter,
  PERMISSION_MODULE,
  MODULE_FILTER,
  PERMISSION_MODULE_LABELS,
  PERMISSION_ACTION_LABELS,
  PERMISSION_ACTION_ORDER,
  MODULE_ACCESS_ORDER,
  MODULE_FILTERS,
} from '@/constants';

import type { Permission } from '@/features/users/types/user-management.types';

// Display labels only; the available modules and actions always come from the API.

export type { ModuleAccess, ModuleFilter } from '@/constants';

export interface PermissionAction {
  permission: Permission;
  action: string;
  label: string;
  granted: boolean;
}

export interface PermissionModule {
  module: string;
  label: string;
  actions: PermissionAction[];
  grantedCount: number;
  totalCount: number;
  access: ModuleAccess;
}

export function getPermissionModule(permission: Permission): string {
  const separator = permission.code.lastIndexOf('.');
  return (
    permission.module ||
    (separator > 0 ? permission.code.slice(0, separator) : PERMISSION_MODULE.OTHER)
  );
}

export function getPermissionAction(permission: Permission): string {
  const separator = permission.code.lastIndexOf('.');
  return (separator >= 0 ? permission.code.slice(separator + 1) : permission.action).toUpperCase();
}

export function groupPermissionsByModule(
  permissions: Permission[],
  grantedCodes: readonly string[]
): PermissionModule[] {
  const granted = new Set(grantedCodes);
  const groups = new Map<string, PermissionAction[]>();
  const seen = new Set<string>();
  for (const permission of permissions) {
    if (seen.has(permission.code)) continue;
    seen.add(permission.code);
    const moduleCode = getPermissionModule(permission);
    const action = getPermissionAction(permission);
    const items = groups.get(moduleCode) ?? [];
    items.push({
      permission,
      action,
      label: PERMISSION_ACTION_LABELS[action] ?? action.replaceAll('_', ' '),
      granted: granted.has(permission.code),
    });
    groups.set(moduleCode, items);
  }
  return [...groups]
    .map<PermissionModule>(([module, actions]) => {
      actions.sort((a, b) => {
        const aIndex = PERMISSION_ACTION_ORDER.indexOf(a.action);
        const bIndex = PERMISSION_ACTION_ORDER.indexOf(b.action);
        return (
          (aIndex < 0 ? PERMISSION_ACTION_ORDER.length : aIndex) -
            (bIndex < 0 ? PERMISSION_ACTION_ORDER.length : bIndex) ||
          a.action.localeCompare(b.action)
        );
      });
      const grantedCount = actions.filter((action) => action.granted).length;
      return {
        module,
        label: PERMISSION_MODULE_LABELS[module.toUpperCase()] ?? module.replaceAll('_', ' '),
        actions,
        grantedCount,
        totalCount: actions.length,
        access:
          grantedCount === 0
            ? MODULE_FILTER.NONE
            : grantedCount === actions.length
              ? MODULE_FILTER.FULL
              : MODULE_FILTER.PARTIAL,
      };
    })
    .sort(
      (a, b) =>
        MODULE_ACCESS_ORDER[a.access] - MODULE_ACCESS_ORDER[b.access] ||
        a.module.localeCompare(b.module)
    );
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLocaleLowerCase(LANGUAGE.VI)
    .trim();
}

export function filterPermissionModules(
  groups: PermissionModule[],
  query: string,
  filter: ModuleFilter
): PermissionModule[] {
  const search = normalizeSearch(query);
  return groups.filter((group) => {
    if (filter !== MODULE_FILTER.ALL && group.access !== filter) return false;
    return (
      !search ||
      normalizeSearch(`${group.module} ${group.label}`).includes(search) ||
      group.actions.some(({ action, label, permission }) =>
        normalizeSearch(
          `${action} ${label} ${permission.code} ${permission.description ?? ''}`
        ).includes(search)
      )
    );
  });
}

export function parseModuleFilter(value: string | null): ModuleFilter {
  return MODULE_FILTERS.find((option) => option.value === value)?.value ?? MODULE_FILTER.ALL;
}

export { MODULE_FILTERS, MODULE_ACCESS_LABELS } from '@/constants';
