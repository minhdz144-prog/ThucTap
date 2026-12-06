'use client';

import { useId, useState } from 'react';
import { ChevronDown, Check, ShieldCheck } from 'lucide-react';
import { ACCOUNT_STATUS, STATUS_LABEL } from '@/constants';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/status-badge';
import { cn } from '@/lib/utils';
import type { ManagedUser, Role, RoleAssignment } from '../types/user-management.types';
import { groupPermissionsByModule } from '../utils/permission-modules';

export function UserIdentity({ user }: { user: ManagedUser }) {
  const status =
    user.status === ACCOUNT_STATUS.LOCKED
      ? STATUS_LABEL.LOCKED
      : user.status === ACCOUNT_STATUS.ACTIVE
        ? STATUS_LABEL.ACTIVE
        : STATUS_LABEL.INACTIVE;
  return (
    <Card className="flex items-center gap-3 bg-[#FAFCFB] p-4">
      <span
        aria-hidden="true"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-[#E7F4ED] text-sm font-semibold text-[#21744F]"
      >
        {user.fullName
          .trim()
          .split(/\s+/)
          .slice(-2)
          .map((word) => word[0])
          .join('')
          .toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold text-[#26332B]">{user.fullName}</p>
        <p className="break-all text-sm text-[#647068]">{user.email}</p>
      </div>
      <StatusBadge status={status} />
    </Card>
  );
}

export function UserDetails({ user, roles }: { user: ManagedUser; roles: Role[] }) {
  const fields = [
    { label: 'Điện thoại', value: user.phone || 'Chưa cập nhật' },
    {
      label: 'Ngày sinh',
      value: user.birthDay ? new Date(user.birthDay).toLocaleDateString('vi-VN') : 'Chưa cập nhật',
    },
    { label: 'Giới tính', value: user.gender || 'Chưa cập nhật' },
  ];
  return (
    <div className="space-y-3">
      <UserIdentity user={user} />
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[#26332B]">Thông tin cá nhân</h3>
        <dl className="grid gap-4 sm:grid-cols-2">
          {fields.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-xs text-[#77827B]">{label}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-[#354239]">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="space-y-3 border-t border-[#E1E6E3] pt-4">
        <div>
          <h3 className="text-sm font-semibold text-[#26332B]">Vai trò & quyền hạn</h3>
          <p className="mt-1 text-xs text-[#77827B]">
            Chọn từng vai trò để xem quyền và kho áp dụng.
          </p>
        </div>
        {user.roles.length ? (
          user.roles.map((assignment) => (
            <UserRoleDetails
              key={assignment.id}
              assignment={assignment}
              role={roles.find((role) => role.code === assignment.roleCode)}
            />
          ))
        ) : (
          <p className="text-sm text-[#77827B]">Tài khoản chưa được gán vai trò.</p>
        )}
      </section>
    </div>
  );
}

export function UserRoleDetails({ assignment, role }: { assignment: RoleAssignment; role?: Role }) {
  const [expanded, setExpanded] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const panelId = useId();
  const expired = assignment.expiresAt !== null && Date.parse(assignment.expiresAt) <= openedAt;
  const unavailable = !assignment.isActive
    ? 'Đã thu hồi'
    : expired
      ? 'Đã hết hạn'
      : role && !role.isActive
        ? 'Vai trò đã ngừng'
        : null;
  const groups = groupPermissionsByModule(
    role?.permissions ?? [],
    role?.permissions.map((p) => p.code) ?? []
  );
  return (
    <Card className="overflow-hidden">
      <Button
        variant="plain"
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={`Xem quyền hạn ${assignment.roleName} · ${assignment.warehouseName ?? 'Toàn hệ thống'}`}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#FAFCFB]"
        onClick={() => setExpanded((value) => !value)}
      >
        <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-[#21744F]" />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-semibold text-[#354239]">
            {assignment.roleName}
          </span>
          <span className="mt-0.5 block text-xs font-normal text-[#77827B]">
            {assignment.warehouseName ?? 'Toàn hệ thống'}
          </span>
          {unavailable && (
            <span className="mt-1 block text-xs font-normal text-[#A33A2B]">{unavailable}</span>
          )}
        </span>
        <span className="shrink-0 text-xs font-normal text-[#647068]">
          {role ? `${role.permissions.length} quyền` : 'Xem quyền'}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-[#647068] transition-transform',
            expanded && 'rotate-180'
          )}
        />
      </Button>
      <div
        id={panelId}
        hidden={!expanded}
        className="space-y-3 border-t border-[#E1E6E3] bg-[#FAFCFB] p-4"
      >
        {unavailable && (
          <p className="text-xs text-[#A33A2B]">
            Các quyền dưới đây không còn được cấp từ vai trò này.
          </p>
        )}
        {!role ? (
          <p role="alert" className="text-sm text-[#77827B]">
            Chưa tải được quyền của vai trò này. Vui lòng tải lại danh sách.
          </p>
        ) : !groups.length ? (
          <p className="text-sm text-[#77827B]">Vai trò này chưa được cấp quyền.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {groups.map((group) => (
              <section key={group.module} className="space-y-2">
                <h4 className="text-xs font-semibold text-[#354239]">{group.label}</h4>
                <ul className="flex flex-wrap gap-1.5">
                  {group.actions.map(({ permission, label }) => (
                    <li
                      key={permission.code}
                      title={permission.description ?? undefined}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE3DF] bg-white px-2.5 py-1.5 text-xs text-[#425047]"
                    >
                      <Check aria-hidden="true" className="size-3 text-[#21744F]" />
                      {label}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
