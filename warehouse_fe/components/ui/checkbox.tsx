import { cn } from '@/lib/utils';
import type { ComponentPropsWithRef } from 'react';

export type CheckboxProps = Omit<ComponentPropsWithRef<'input'>, 'type'>;

export function Checkbox({ className, ...props }: CheckboxProps) {
  return <input type="checkbox" className={cn('size-4 accent-[#21744F]', className)} {...props} />;
}
