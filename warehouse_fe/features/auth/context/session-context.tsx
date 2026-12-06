'use client';

import {
  LANGUAGE,
  WAREHOUSE_SCOPE,
  type PermissionCode,
  USER_ROLE,
  ROLE_MAP,
  ROLE_PRIORITY,
  ROUTES,
} from '@/constants';

import { sessionRoleDisplay } from '../utils/role-display';
import { canAccessRoute } from '@/features/auth/utils/permissions';
import { authApi } from '@/features/auth/login/services/auth.service';
import type { UserRole, WmsUser } from '@/features/auth/types/session.types';
import { useAuthStore } from '@/stores/auth.store';
import { type ReactNode, createContext, useContext, useEffect, useMemo } from 'react';

interface SessionContextValue {
  user: WmsUser;
  roles: UserRole[];
  warehouses: WorkingWarehouse[];
  workingWarehouse: WorkingWarehouse;
  setWorkingWarehouse: (key: string) => void;
  can: (permission: PermissionCode) => boolean;
  canAccess: (pathname: string) => boolean;
}

export interface WorkingWarehouse {
  key: string;
  id: string | null;
  name: string;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'SF';
  if (words.length === 1) return words[0].slice(0, 2).toLocaleUpperCase(LANGUAGE.VI);
  return `${words[0][0]}${words.at(-1)?.[0] ?? ''}`.toLocaleUpperCase(LANGUAGE.VI);
}

export function WmsSessionProvider({ children }: { children: ReactNode }) {
  const authUser = useAuthStore((state) => state.user);
  const workingWarehouseKey = useAuthStore((state) => state.workingWarehouseKey);
  const setWorkingWarehouseKey = useAuthStore((state) => state.setWorkingWarehouseKey);
  const availableWarehouses = useAuthStore((state) => state.availableWarehouses);

  useEffect(() => {
    if (!authUser?.assignments.some((assignment) => assignment.warehouseId === null)) return;
    let active = true;
    void authApi
      .workingWarehouses()
      .then((items) => {
        if (!active) return;
        const state = useAuthStore.getState();
        state.setAvailableWarehouses(items);
        const selected = state.workingWarehouseKey;
        if (
          selected?.startsWith(WAREHOUSE_SCOPE.PREFIX) &&
          !items.some((item) => `${WAREHOUSE_SCOPE.PREFIX}${item.id}` === selected)
        ) {
          state.setWorkingWarehouseKey(WAREHOUSE_SCOPE.ALL);
        }
      })
      .catch(() => {
        /* API errors are announced by the central interceptor. */
      });
    return () => {
      active = false;
    };
  }, [authUser]);

  const value = useMemo<SessionContextValue | null>(() => {
    if (!authUser) return null;

    const hasGlobalAssignment = authUser.assignments.some(
      (assignment) => assignment.warehouseId === null
    );
    const assignedWarehouses = Array.from(
      new Map(
        authUser.assignments
          .filter((assignment) => assignment.warehouseId !== null && Boolean(assignment.warehouse))
          .map((assignment) => [
            assignment.warehouseId as string,
            {
              key: `${WAREHOUSE_SCOPE.PREFIX}${assignment.warehouseId}`,
              id: assignment.warehouseId,
              name: assignment.warehouse as string,
            },
          ])
      ).values()
    );
    const warehouses: WorkingWarehouse[] = [
      ...(hasGlobalAssignment ? [{ key: WAREHOUSE_SCOPE.ALL, id: null, name: 'Tất cả kho' }] : []),
      ...(hasGlobalAssignment
        ? availableWarehouses.map((warehouse) => ({
            key: `${WAREHOUSE_SCOPE.PREFIX}${warehouse.id}`,
            id: warehouse.id,
            name: warehouse.name,
          }))
        : assignedWarehouses),
    ];
    if (warehouses.length === 0) {
      warehouses.push({ key: WAREHOUSE_SCOPE.UNASSIGNED, id: null, name: 'Chưa được gán kho' });
    }
    // Preserve a saved global user's selection while the warehouse catalog loads.
    // The response above validates it and resets a removed warehouse to ALL.
    const pendingWarehouse =
      hasGlobalAssignment &&
      availableWarehouses.length === 0 &&
      workingWarehouseKey?.startsWith(WAREHOUSE_SCOPE.PREFIX) &&
      /^[1-9]\d*$/.test(workingWarehouseKey.slice(WAREHOUSE_SCOPE.PREFIX.length))
        ? {
            key: workingWarehouseKey,
            id: workingWarehouseKey.slice(WAREHOUSE_SCOPE.PREFIX.length),
            name: `Kho #${workingWarehouseKey.slice(WAREHOUSE_SCOPE.PREFIX.length)}`,
          }
        : undefined;
    const workingWarehouse =
      warehouses.find((warehouse) => warehouse.key === workingWarehouseKey) ??
      pendingWarehouse ??
      warehouses[0];
    const effectiveAssignments = authUser.assignments.filter(
      (assignment) =>
        workingWarehouse.key === WAREHOUSE_SCOPE.ALL ||
        assignment.warehouseId === null ||
        assignment.warehouseId === workingWarehouse.id
    );
    const roles = Array.from(
      new Set(
        effectiveAssignments
          .map((assignment) => ROLE_MAP[assignment.role])
          .filter((role): role is UserRole => Boolean(role))
      )
    );
    const effectiveRoles: UserRole[] = roles.length > 0 ? roles : [USER_ROLE.VIEWER];
    const primaryRole =
      ROLE_PRIORITY.find((candidate) => effectiveRoles.includes(candidate)) ?? USER_ROLE.VIEWER;
    const permissionCodes = new Set(
      effectiveAssignments.flatMap((assignment) => assignment.permissions)
    );
    const globalPermissionCodes = new Set(authUser.assignments.flatMap((a) => a.permissions));

    const roleDisplay = sessionRoleDisplay(effectiveAssignments);
    return {
      user: {
        id: authUser.id,
        initials: getInitials(authUser.name),
        name: authUser.name,
        email: authUser.email,
        role: primaryRole,
        roleLabel: roleDisplay.label,
        roleShortLabel: roleDisplay.short,
        warehouse: workingWarehouse.name,
        lastActive: 'Vừa xong',
        active: true,
      },
      roles: effectiveRoles,
      warehouses,
      workingWarehouse,
      setWorkingWarehouse: setWorkingWarehouseKey,
      can: (permission) => permissionCodes.has(permission),
      canAccess: (pathname) =>
        canAccessRoute(
          pathname === ROUTES.MASTER_DATA ? globalPermissionCodes : permissionCodes,
          pathname
        ),
    };
  }, [authUser, availableWarehouses, setWorkingWarehouseKey, workingWarehouseKey]);

  if (!value) return null;

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useWmsSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useWmsSession must be used inside WmsSessionProvider');
  return context;
}
