'use client';
import { changeLocationPurpose, isNonPickableFormPurpose } from '../utils/location-form';
import { locationEditorSteps } from '../schemas/location-form-steps';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { LOCATION_CHILD_TYPE, LOCATION_TYPE, WAREHOUSE_EDITOR_KIND } from '@/constants';
import { WarehouseFields } from './warehouse-fields';
import { FormStep } from '@/components/ui/form-steps';
import { LocationTypeIcon } from '@/components/common/location-type-icon';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import type { useWarehouseLocationPage } from '@/features/locations/hooks/use-warehouse-location-page';
import type {
  LocationPurpose,
  LocationType,
} from '@/features/locations/types/warehouse-location.types';

interface Props {
  state: ReturnType<typeof useWarehouseLocationPage>;
  typeLabel: Record<LocationType, string>;
  purposeLabel: Record<LocationPurpose, string>;
}

export function WarehouseLocationDialogs({ state, typeLabel, purposeLabel }: Props) {
  const locationType =
    state.editor?.kind === WAREHOUSE_EDITOR_KIND.LOCATION
      ? (state.editor.item?.locationType ??
        (state.editor.parent
          ? LOCATION_CHILD_TYPE[
              state.editor.parent.locationType as Exclude<LocationType, typeof LOCATION_TYPE.BIN>
            ]
          : LOCATION_TYPE.ZONE))
      : undefined;
  const deletedName =
    state.deletion?.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE
      ? state.deletion.item.name
      : state.deletion?.item.code;

  return (
    <>
      <Dialog
        open={Boolean(state.editor)}
        onOpenChange={(open) => {
          if (!open && !state.busy) state.setEditor(null);
        }}
      >
        <FormDialogContent
          busy={state.busy}
          onCancel={() => state.setEditor(null)}
          steps={locationEditorSteps(state.locationForm, state.editor?.kind)}
          onSubmit={(event) => {
            event.preventDefault();
            if (!state.busy) void state.save();
          }}
          header={
            <DialogHeader>
              <DialogTitle>
                {state.editor?.item ? 'Sửa' : 'Thêm'}{' '}
                {state.editor?.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE ? 'kho' : 'vị trí'}
              </DialogTitle>
              <DialogDescription>
                {state.editor?.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE
                  ? 'Thông tin kho trong sơ đồ cây.'
                  : 'Vị trí mới được thêm vào đúng cấp của vị trí cha.'}
              </DialogDescription>
            </DialogHeader>
          }
          footer={
            <DialogFooter>
              <Button
                variant="outline"
                type="button"
                disabled={state.busy}
                onClick={() => state.setEditor(null)}
              >
                Hủy
              </Button>
              <PrimaryButton type="submit" disabled={state.busy}>
                {state.busy ? 'Đang lưu…' : state.editor?.item ? 'Lưu thay đổi' : 'Tạo'}
              </PrimaryButton>
            </DialogFooter>
          }
        >
          {state.editor?.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE ? (
            <WarehouseFields
              value={state.warehouseForm}
              onChange={state.setWarehouseForm}
              editing={Boolean(state.editor.item)}
            />
          ) : state.editor?.kind === WAREHOUSE_EDITOR_KIND.LOCATION ? (
            <fieldset disabled={state.busy} className="grid gap-3">
              <FormStep index={0}>
                <p className="flex flex-wrap items-center gap-1 text-sm text-[#647068]">
                  <LocationTypeIcon type={locationType} />
                  Cấp: <strong>{locationType ? typeLabel[locationType] : '—'}</strong>
                  {state.editor.parent && (
                    <>
                      {' '}
                      · Cha: <strong>{state.editor.parent.code}</strong>
                    </>
                  )}
                </p>
                <TextField
                  label="Mã vị trí"
                  required
                  value={state.locationForm.code}
                  onValueChange={(code) =>
                    state.setLocationForm((current) => ({ ...current, code }))
                  }
                />
                <SelectField
                  label="Mục đích"
                  required
                  value={state.locationForm.purpose}
                  onValueChange={(purpose) =>
                    state.setLocationForm((current) => changeLocationPurpose(current, purpose))
                  }
                  options={Object.entries(purposeLabel).map(([value, label]) => ({ value, label }))}
                />
              </FormStep>
              <FormStep index={1}>
                <p className="text-sm">
                  <strong>{state.locationForm.code}</strong> ·{' '}
                  {purposeLabel[state.locationForm.purpose]}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField
                    min={0}
                    step="any"
                    label="Tải trọng tối đa (kg)"
                    type="number"
                    value={state.locationForm.maxWeight}
                    onValueChange={(maxWeight) =>
                      state.setLocationForm((current) => ({ ...current, maxWeight }))
                    }
                  />
                  <TextField
                    min={0}
                    step="any"
                    label="Thể tích tối đa (m³)"
                    type="number"
                    value={state.locationForm.maxVolume}
                    onValueChange={(maxVolume) =>
                      state.setLocationForm((current) => ({ ...current, maxVolume }))
                    }
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-[#354239]">
                  <Checkbox
                    checked={state.locationForm.isPickable}
                    disabled={isNonPickableFormPurpose(state.locationForm.purpose)}
                    onChange={(event) =>
                      state.setLocationForm((current) => ({
                        ...current,
                        isPickable: event.target.checked,
                      }))
                    }
                  />
                  Cho phép lấy hàng tại vị trí này
                </label>
                {(['canPutaway', 'canStore'] as const).map((flag) => (
                  <label key={flag} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={state.locationForm[flag]}
                      onChange={(event) =>
                        state.setLocationForm((current) => ({
                          ...current,
                          [flag]: event.target.checked,
                        }))
                      }
                    />
                    {flag === 'canPutaway'
                      ? 'Cho phép cất/chuyển hàng vào ô'
                      : 'Cho phép lưu trữ hàng tại ô'}
                  </label>
                ))}
              </FormStep>
            </fieldset>
          ) : null}
          {state.error && <WorkflowFeedback error={state.error} />}
        </FormDialogContent>
      </Dialog>

      <Dialog
        open={Boolean(state.deletion)}
        onOpenChange={(open) => {
          if (!open) state.setDeletion(null);
        }}
      >
        <FormDialogContent
          header={
            <DialogHeader>
              <DialogTitle>
                Vô hiệu hoá{' '}
                {state.deletion?.kind === WAREHOUSE_EDITOR_KIND.WAREHOUSE ? 'kho' : 'vị trí'}?
              </DialogTitle>
              <DialogDescription>
                {deletedName} sẽ không còn hiển thị trong danh sách. Dữ liệu lịch sử vẫn được giữ.
                Vị trí cha phải vô hiệu hoá các vị trí con trước; kho còn tồn hàng không thể vô hiệu
                hoá.
              </DialogDescription>
            </DialogHeader>
          }
          footer={
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => state.setDeletion(null)}>
                Hủy
              </Button>
              <PrimaryButton disabled={state.busy} onClick={() => void state.deactivate()}>
                {state.busy ? 'Đang xử lý…' : 'Vô hiệu hoá'}
              </PrimaryButton>
            </DialogFooter>
          }
        >
          {state.error && <WorkflowFeedback error={state.error} />}
        </FormDialogContent>
      </Dialog>
    </>
  );
}
