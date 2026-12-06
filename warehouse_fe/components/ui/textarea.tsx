import { cn } from '@/lib/utils';
import type { ComponentPropsWithRef } from 'react';

export function Textarea({ className, ...props }: ComponentPropsWithRef<'textarea'>) {
  return (
    <textarea
      className={cn(
        'min-h-20 w-full rounded-lg border border-[#DDE3DF] px-3 py-2 text-sm outline-none focus:border-[#21744F]',
        className
      )}
      {...props}
    />
  );
}
