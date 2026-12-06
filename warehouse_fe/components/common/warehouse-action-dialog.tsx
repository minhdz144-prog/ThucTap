'use client';

import { useState, type ReactNode } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useAuthStore } from '@/stores/auth.store';
import type { PermissionCode } from '@/constants';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { SelectField } from '@/components/ui/fields';
import { Button } from '@/components/ui/button';

// Reads may span warehouses; a mutation always has an explicit warehouse.
export function WarehouseActionDialog({
  warehouseId,
  permission,
  title,
  onClose,
  children,
}: {
  warehouseId?: number;
  permission: PermissionCode;
  title: string;
  onClose: () => void;
  children: (warehouseId: number) => ReactNode;
}) {
  const { warehouses } = useWmsSession();
  const user = useAuthStore((state) => state.user);
  const [chosen, setChosen] = useState('');
  const [confirmed, setConfirmed] = useState<number>();
  if (warehouseId !== undefined || confirmed !== undefined)
    return children(warehouseId ?? confirmed!);
  const options = warehouses
    .filter(
      (w) =>
        w.id &&
        user?.assignments.some(
          (a) =>
            (a.warehouseId === null || a.warehouseId === w.id) && a.permissions.includes(permission)
        )
    )
    .map((w) => ({ value: w.id!, label: w.name }));
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent
        className="max-w-lg"
        header={
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>Chọn kho thực hiện để tiếp tục nhập thông tin.</DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button disabled={!chosen} onClick={() => setConfirmed(Number(chosen))}>
              Tiếp tục
            </Button>
          </DialogFooter>
        }
      >
        <SelectField
          label="Kho thực hiện"
          required
          placeholder="Chọn kho"
          value={chosen}
          options={options}
          onValueChange={setChosen}
        />
      </FormDialogContent>
    </Dialog>
  );
}
