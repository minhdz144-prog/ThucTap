import { cn } from '@/lib/utils';
import type { ComponentPropsWithRef } from 'react';

export const inputStyles =
  'h-11 min-w-0 w-full rounded-lg border border-[#DDE3DF] px-3 text-base sm:h-10 sm:text-sm outline-none focus:border-[#21744F]';

export type InputProps = ComponentPropsWithRef<'input'>;

export function Input({ className, type, ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        type === 'file'
          ? 'block w-full rounded-lg border border-[#DDE3DF] p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-[#E7F4ED] file:px-3 file:py-1 file:text-[#21744F]'
          : inputStyles,
        className
      )}
      {...props}
    />
  );
}
