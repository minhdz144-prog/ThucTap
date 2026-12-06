export interface FormStepStatus {
  title: string;
  valid: boolean;
  error?: string;
}

/** Reuse schema errors without duplicating its validation rules in the stepper. */
export function stepValidation(
  result: {
    success: boolean;
    error?: { issues: readonly { path: readonly PropertyKey[]; message: string }[] };
  },
  fields: readonly string[],
  extraError?: string
): Pick<FormStepStatus, 'valid' | 'error'> {
  const error =
    extraError ||
    result.error?.issues.find((issue) => fields.includes(String(issue.path[0])))?.message;
  return { valid: !error, error };
}

export function canVisitStep(steps: readonly FormStepStatus[], target: number): boolean {
  return target >= 0 && target < steps.length && steps.slice(0, target).every((step) => step.valid);
}
