'use client';

import { useResourceRefresh } from '@/hooks/use-resource-refresh';
import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import { type UsersView, DEFAULT_PAGINATION, USERS_VIEW, PERMISSION } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import { userManagementService } from '@/features/users/services/user-management.service';
import type {
  ManagedUser,
  Permission,
  Role,
  Warehouse,
  UserAccountSelection,
} from '@/features/users/types/user-management.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUserManagementAccess } from './use-user-management-access';

export function useUsersPage(view: UsersView) {
  const { can } = useWmsSession();
  const canManage = useUserManagementAccess();
  const { t } = useTranslation();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useToastError(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<UserAccountSelection | null>(null);
  const [selectedRoleCode, setSelectedRoleCode] = useState('');
  const [roleEditorOpen, setRoleEditorOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const loadRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    setLoading(true);
    setError(null);
    try {
      const [list, roleItems, warehouseItems, permissionItems] = await Promise.all([
        view === USERS_VIEW.USERS && can(PERMISSION.USER.READ)
          ? userManagementService.getUsers({ page, pageSize, keyword: query || undefined })
          : { items: [], totalItem: 0 },
        can(PERMISSION.USER.READ) ? userManagementService.getRoles() : [],
        view === USERS_VIEW.USERS && can(PERMISSION.WAREHOUSE.READ)
          ? userManagementService.getWarehouses()
          : [],
        view === USERS_VIEW.PERMISSIONS && can(PERMISSION.USER.READ)
          ? userManagementService.getPermissions()
          : [],
      ]);
      if (request !== loadRequest.current) return;
      setUsers(list.items);
      setTotal(list.totalItem);
      setRoles(roleItems);
      setWarehouses(warehouseItems);
      setPermissions(permissionItems);
    } catch (err) {
      if (request === loadRequest.current) setError(getWmsErrorMessage(err));
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [can, page, pageSize, query, setError, view]);
  useResourceRefresh(can(PERMISSION.USER.READ), load);

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleEditorOpen(true);
  };
  const roleRequest = useRef(0);
  const openEditRole = async (role: Role) => {
    const request = ++roleRequest.current;
    try {
      const fresh = await userManagementService.getRole(role.id);
      if (request === roleRequest.current) {
        setEditingRole(fresh);
        setRoleEditorOpen(true);
      }
    } catch (e) {
      if (request === roleRequest.current) setError(getWmsErrorMessage(e));
    }
  };
  const handleRoleSaved = async (role: Role) => {
    setSelectedRoleCode(role.code);
    const message = editingRole ? 'Đã cập nhật vai trò và quyền.' : 'Đã tạo vai trò và gán quyền.';
    setNotice(message);
    showToastMessage('success', message);
    await load();
  };
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  return {
    can,
    canManage,
    t,
    users,
    roles,
    permissions,
    warehouses,
    query,
    setQuery,
    page,
    setPage,
    pageSize,
    setPageSize,
    total,
    loading,
    error,
    createOpen,
    setCreateOpen,
    selected,
    setSelected,
    selectedRoleCode,
    setSelectedRoleCode,
    roleEditorOpen,
    setRoleEditorOpen,
    editingRole,
    openCreateRole,
    openEditRole,
    handleRoleSaved,
    notice,
    load,
  };
}
