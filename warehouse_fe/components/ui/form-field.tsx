import { RequiredMark } from '@/components/ui/required-mark';
import { cn } from '@/lib/utils';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export type FormFieldProps = ComponentPropsWithoutRef<'label'> & {
  label: ReactNode;
  required?: boolean;
};

export function FormField({ label, required, className, children, ...props }: FormFieldProps) {
  return (
    <label className={cn('block min-w-0 text-sm font-medium text-[#354239]', className)} {...props}>
      {label}
      {required && <RequiredMark />}
      {children}
    </label>
  );
}
