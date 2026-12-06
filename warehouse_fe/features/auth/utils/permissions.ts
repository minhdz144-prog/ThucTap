import { ROUTE_MODULES, ROUTES } from '@/constants';

export { ROUTE_MODULES } from '@/constants';

export function hasModulePermission(
  codes: ReadonlySet<string>,
  modules: readonly string[]
): boolean {
  return Array.from(codes).some((code) => modules.some((module) => code.startsWith(`${module}.`)));
}

export function canAccessRoute(codes: ReadonlySet<string>, pathname: string): boolean {
  if (pathname === ROUTES.DASHBOARD) return codes.size > 0;
  const modules = ROUTE_MODULES[pathname];
  return modules ? hasModulePermission(codes, modules) : false;
}
