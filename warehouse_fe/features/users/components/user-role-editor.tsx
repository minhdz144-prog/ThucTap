'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { PERMISSION } from '@/constants';
import { Card } from '@/components/ui/card';
import { Button, IconButton } from '@/components/ui/button';
import { SelectField } from '@/components/ui/fields';
import { Trash2, Plus } from 'lucide-react';
import { useRoleAssignmentForm } from '../hooks/use-users-forms';
import type { ManagedUser, Role, Warehouse } from '../types/user-management.types';

export function UserRoleEditor({
  user,
  roles,
  warehouses,
  onSaved,
  onClose,
  disabled,
}: {
  user: ManagedUser;
  roles: Role[];
  warehouses: Warehouse[];
  onSaved: () => void;
  onClose: () => void;
  disabled: boolean;
}) {
  const { canManage, canAssign, form, setForm, message, submitting, assign, revoke } =
    useRoleAssignmentForm({
      user,
      roles,
      onSaved,
      onOpenChange: (open) => {
        if (!open) onClose();
      },
    });
  const availableRoles = roles.filter(
    (role) => role.isActive && canAssign(role.code, form.warehouseId)
  );
  const canAssignInWarehouse = (warehouseId: string) =>
    roles.some((role) => role.isActive && canAssign(role.code, warehouseId));
  const changeWarehouse = (warehouseId: string) =>
    setForm((current) => ({
      ...current,
      warehouseId,
      role: canAssign(current.role, warehouseId)
        ? current.role
        : (roles.find((role) => role.isActive && canAssign(role.code, warehouseId))?.code ?? ''),
    }));
  if (!canManage(PERMISSION.USER.UPDATE)) return null;
  return (
    <details className="group border-t border-[#E1E6E3] pt-4">
      <summary className="cursor-pointer text-sm font-semibold text-[#354239] focus-visible:outline-2 focus-visible:outline-[#21744F]">
        Quản lý vai trò & kho
      </summary>
      <div className="mt-4 space-y-3">
        {user.roles
          .filter((role) => role.isActive)
          .map((role) => (
            <Card key={role.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <div>
                <p className="font-medium">{role.roleName}</p>
                <p className="text-xs text-[#77827B]">{role.warehouseName ?? 'Toàn hệ thống'}</p>
              </div>
              <IconButton
                tone="danger"
                aria-label={`Thu hồi ${role.roleName}`}
                disabled={disabled || submitting}
                onClick={() => void revoke(role.id)}
              >
                <Trash2 className="size-4" />
              </IconButton>
            </Card>
          ))}
        <fieldset disabled={disabled || submitting} className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Vai trò mới"
            required
            value={form.role}
            onValueChange={(role) => setForm((current) => ({ ...current, role }))}
            options={availableRoles.map((role) => ({ value: role.code, label: role.name }))}
          />
          <SelectField
            label="Kho áp dụng"
            value={form.warehouseId}
            onValueChange={changeWarehouse}
            options={[
              ...(canAssignInWarehouse('') ? [{ value: '', label: 'Toàn hệ thống' }] : []),
              ...warehouses
                .filter((warehouse) => canAssignInWarehouse(String(warehouse.id)))
                .map((warehouse) => ({
                  value: String(warehouse.id),
                  label: warehouse.name,
                })),
            ]}
          />
        </fieldset>
        <Button
          variant="outline"
          disabled={disabled || submitting || !canAssign(form.role, form.warehouseId)}
          onClick={() => void assign()}
        >
          <Plus className="size-4" />
          {submitting ? 'Đang lưu…' : 'Gán vai trò'}
        </Button>
        {message && <WorkflowFeedback error={message} />}
      </div>
    </details>
  );
}
