import { stepValidation } from '@/lib/form-steps';
import { locationFormSchema, type LocationForm } from './warehouse-location';
import { WAREHOUSE_EDITOR_KIND } from '@/constants';
export function locationEditorSteps(form: LocationForm, kind?: string) {
  const validation = locationFormSchema.safeParse(form);

  return kind === WAREHOUSE_EDITOR_KIND.LOCATION
    ? [
        {
          title: 'Vị trí & mục đích',
          ...stepValidation(validation, ['code', 'purpose']),
        },
        {
          title: 'Sức chứa & sử dụng',
          ...stepValidation(
            validation,
            ['maxWeight', 'maxVolume', 'isPickable', 'canPutaway', 'canStore'],
            [form.maxWeight, form.maxVolume].some(
              (v) => v.trim() && (!Number.isFinite(Number(v)) || Number(v) < 0)
            )
              ? 'Sức chứa phải là số không âm hoặc để trống.'
              : undefined
          ),
        },
      ]
    : undefined;
}
