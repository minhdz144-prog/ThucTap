'use client';

import { RECORD_STATUS, STATUS_LABEL, ACCOUNT_STATUS } from '@/constants';

import { IconButton } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/common/status-badge';
import { RecordSummary } from '@/components/common/record-summary';
import type { ManagedUser, UserAccountAction } from '@/features/users/types/user-management.types';
import { Eye, Pencil, LockKeyhole, LockKeyholeOpen, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

export function UserTable({
  items,
  loading,
  total,
  page,
  pageSize,
  canView,
  canUpdate,
  canDelete,
  onAction,
  onPageChange,
  onPageSizeChange,
}: {
  items: ManagedUser[];
  loading: boolean;
  total: number;
  page: number;
  pageSize: number;
  canView: boolean;
  canUpdate: (user: ManagedUser) => boolean;
  canDelete: (user: ManagedUser) => boolean;
  onAction: (user: ManagedUser, action: UserAccountAction) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const { t } = useTranslation();
  const accountActions = (user: ManagedUser) => {
    const locked = user.status === ACCOUNT_STATUS.LOCKED;
    const actions = [
      { action: 'view', label: 'Xem', icon: Eye, allowed: canView },
      { action: 'edit', label: 'Sửa', icon: Pencil, allowed: canUpdate(user) },
      {
        action: locked ? 'unlock' : 'lock',
        label: locked ? 'Mở khóa' : 'Khóa',
        icon: locked ? LockKeyholeOpen : LockKeyhole,
        allowed: canUpdate(user),
      },
      { action: 'delete', label: 'Xóa', icon: Trash2, allowed: canDelete(user) },
    ] as const;
    return (
      <div className="flex items-center gap-1">
        {actions
          .filter((item) => item.allowed)
          .map(({ action, label, icon: Icon }) => (
            <IconButton
              key={action}
              tone={action === 'delete' ? 'danger' : 'neutral'}
              type="button"
              aria-label={`${label} tài khoản ${user.fullName}`}
              title={`${label} tài khoản`}
              onClick={() => onAction(user, action)}
            >
              <Icon aria-hidden="true" className="size-4" />
            </IconButton>
          ))}
      </div>
    );
  };
  return (
    <DataTable
      items={items}
      getKey={(user) => user.id}
      loading={loading}
      emptyText="Không có người dùng phù hợp."
      pagination={{ total, page, pageSize, onPageChange, onPageSizeChange }}
      columns={[
        {
          id: 'user',
          weight: 2,
          header: 'Người dùng',
          render: (user) => (
            <div className="grid w-full grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-3">
              <span className="grid size-9 place-items-center rounded-full bg-[#EEF2EF] text-xs font-bold text-[#536158]">
                {initials(user.fullName)}
              </span>
              <div className="min-w-0 text-left">
                <p className="font-semibold text-[#26332B]">{user.fullName}</p>
                <p className="text-xs text-[#879189]">{user.email}</p>
              </div>
            </div>
          ),
        },
        {
          id: 'roles',
          weight: 2.2,
          header: 'Vai trò & kho',
          render: (user) => (
            <div className="flex min-w-0 flex-nowrap gap-1.5">
              {user.roles
                .filter((role) => role.isActive)
                .map((role) => (
                  <span
                    key={role.id}
                    title={`${role.roleName} · ${role.warehouseName ?? t('Toàn hệ thống')}`}
                    className="min-w-0 shrink truncate rounded-md bg-[#E7F4ED] px-2 py-1 text-xs font-medium text-[#21744F]"
                  >
                    {role.roleName} · {role.warehouseName ?? t('Toàn hệ thống')}
                  </span>
                ))}
            </div>
          ),
        },
        {
          id: 'status',
          header: 'Trạng thái',
          render: (user) => (
            <StatusBadge
              status={
                user.status === ACCOUNT_STATUS.LOCKED
                  ? STATUS_LABEL.LOCKED
                  : user.status === RECORD_STATUS.ACTIVE
                    ? STATUS_LABEL.ACTIVE
                    : STATUS_LABEL.INACTIVE
              }
            />
          ),
        },
        {
          id: 'action',
          weight: 1.4,
          header: 'Thao tác',
          truncate: false,
          render: accountActions,
        },
      ]}
      renderMobile={(user) => (
        <RecordSummary
          title={user.fullName}
          subtitle={user.email}
          avatar={
            <span className="grid size-10 place-items-center rounded-full bg-[#EEF2EF] text-xs font-bold text-[#536158]">
              {initials(user.fullName)}
            </span>
          }
          status={
            <StatusBadge
              status={
                user.status === ACCOUNT_STATUS.LOCKED
                  ? STATUS_LABEL.LOCKED
                  : user.status === RECORD_STATUS.ACTIVE
                    ? STATUS_LABEL.ACTIVE
                    : STATUS_LABEL.INACTIVE
              }
            />
          }
          actions={accountActions(user)}
        >
          <div className="flex min-w-0 flex-wrap gap-1.5 sm:pl-[3.25rem]">
            {user.roles
              .filter((role) => role.isActive)
              .map((role) => (
                <span
                  key={role.id}
                  className="max-w-full rounded-md bg-[#E7F4ED] px-2 py-1 text-xs font-medium text-[#21744F] [overflow-wrap:anywhere]"
                >
                  {role.roleName} · {role.warehouseName ?? t('Toàn hệ thống')}
                </span>
              ))}
          </div>
        </RecordSummary>
      )}
    />
  );
}
