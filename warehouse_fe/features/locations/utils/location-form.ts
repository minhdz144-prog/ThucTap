import { NON_PICKABLE_FORM_PURPOSES } from '../location.constants';
import type { LocationForm } from '../schemas/warehouse-location';
import type { LocationPurpose } from '../types/warehouse-location.types';
export function isNonPickableFormPurpose(purpose: string) {
  return NON_PICKABLE_FORM_PURPOSES.some((value) => value === purpose);
}
export function changeLocationPurpose(current: LocationForm, purpose: string): LocationForm {
  return {
    ...current,
    purpose: purpose as LocationPurpose,
    isPickable: isNonPickableFormPurpose(purpose) ? false : current.isPickable,
  };
}
