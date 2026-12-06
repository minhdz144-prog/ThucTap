import type { z } from 'zod';

export type ValidationFieldErrors<T> = Partial<Record<keyof T, string>>;

export type ValidationResult<T> =
  | { success: true; data: T; fieldErrors: ValidationFieldErrors<T> }
  | { success: false; data: null; fieldErrors: ValidationFieldErrors<T> };

/**
 * Validates an unknown payload and converts Zod issues into one message per
 * top-level form field. Domain schemas remain responsible for validation rules.
 */
export function validateSchema<T>(schema: z.ZodType<T>, payload: unknown): ValidationResult<T> {
  const result = schema.safeParse(payload);

  if (result.success) {
    return { success: true, data: result.data, fieldErrors: {} };
  }

  const fieldErrors: ValidationFieldErrors<T> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (typeof field !== 'string') continue;

    const key = field as keyof T;
    if (fieldErrors[key] === undefined) {
      fieldErrors[key] = issue.message;
    }
  }

  return { success: false, data: null, fieldErrors };
}
