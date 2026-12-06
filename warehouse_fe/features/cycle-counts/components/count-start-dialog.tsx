'use client';
import { useCountStart } from '../hooks/use-count-start';
import { Checkbox } from '@/components/ui/checkbox';
import { LOCATION_TYPE, PERMISSION } from '@/constants';
import {
  Dialog,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from '@/components/ui/dialog';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Select } from '@/components/ui/select';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { countLocations } from '../utils/cycle-count.utils';
export function CountStartDialog({
  warehouseId,
  onClose,
  onSaved,
}: {
  warehouseId: number;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const {
    can,
    catalogs,
    action,
    locationId,
    setLocationId,
    confirmed,
    setConfirmed,
    uncertain,
    submit,
  } = useCountStart({ warehouseId, onClose, onSaved });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !action.busy) onClose();
      }}
    >
      <FormDialogContent
        header={
          <DialogHeader>
            <DialogTitle>Bắt đầu kiểm kê</DialogTitle>
            <DialogDescription>
              Các ô kệ trong phạm vi sẽ bị khóa giao dịch kho cho đến khi hoàn tất, duyệt, từ chối
              hoặc hủy kiểm kê.
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            <Button type="button" variant="outline" disabled={action.busy} onClick={onClose}>
              Hủy
            </Button>
            <PrimaryButton
              type="submit"
              disabled={
                action.busy ||
                uncertain ||
                !confirmed ||
                !locationId ||
                !can(PERMISSION.STOCK.ADJUST) ||
                !can(PERMISSION.LOCATION.READ)
              }
            >
              {action.busy ? 'Đang tạo…' : 'Bắt đầu kiểm kê'}
            </PrimaryButton>
          </DialogFooter>
        }
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <WorkflowFeedback
          error={action.error || catalogs.locations.error}
          loading={catalogs.locations.loading}
          onRetry={() => void catalogs.locations.reload()}
        />
        {!can(PERMISSION.LOCATION.READ) && (
          <p role="alert">Cần quyền xem vị trí để chọn phạm vi kiểm kê.</p>
        )}
        {uncertain && (
          <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">
            Yêu cầu có thể đã tạo đợt kiểm kê. Đóng form và kiểm tra danh sách trước khi bắt đầu đợt
            khác.
          </p>
        )}
        <fieldset disabled={action.busy || uncertain} className="space-y-3">
          <FormField label="Khu vực / Ô kệ" required>
            <Select
              className="mt-1"
              required
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
            >
              <option value="">Chọn phạm vi kiểm kê</option>
              {countLocations(catalogs.locations.data ?? [], warehouseId).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.fullPath || l.code} ·{' '}
                  {l.locationType === LOCATION_TYPE.ZONE ? 'Khu vực' : 'Ô kệ'}
                </option>
              ))}
            </Select>
          </FormField>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox
              className="mt-1"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Tôi xác nhận khóa giao dịch trong phạm vi để kiểm kê.
          </label>
        </fieldset>
      </FormDialogContent>
    </Dialog>
  );
}
