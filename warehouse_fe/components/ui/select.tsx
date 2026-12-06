import { inputStyles } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { ComponentPropsWithRef } from 'react';

export type SelectProps = ComponentPropsWithRef<'select'>;

export function Select({ className, ...props }: SelectProps) {
  return <select className={cn(inputStyles, 'bg-white', className)} {...props} />;
}
