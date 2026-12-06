import { cn } from '@/lib/utils';
import type { ComponentPropsWithRef } from 'react';

const variants = {
  primary:
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#21744F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#185B3D] disabled:bg-[#DCE7E1] disabled:text-[#84948A]',
  outline:
    'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#DDE3DF] px-4 text-sm font-semibold transition hover:bg-[#F2F6F4] disabled:opacity-40',
  dangerOutline:
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#F8C9C5] px-4 py-2 text-sm font-semibold text-[#A33A2B] transition hover:bg-[#FDF3F2] disabled:opacity-40',
  ghost:
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#647068] transition hover:bg-[#F2F6F4] disabled:opacity-40',
  link: 'inline-flex items-center justify-center gap-2 rounded text-sm font-semibold text-[#21744F] hover:underline disabled:opacity-40',
  dangerLink:
    'inline-flex items-center justify-center gap-2 rounded text-sm font-semibold text-[#A33A2B] hover:underline disabled:opacity-40',
  plain: '',
};

export type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: keyof typeof variants;
};

export function buttonStyles(variant: keyof typeof variants = 'primary', className?: string) {
  return cn(
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21744F] disabled:cursor-not-allowed',
    variants[variant],
    className
  );
}

export function Button({ variant = 'primary', type = 'button', className, ...props }: ButtonProps) {
  return <button type={type} className={buttonStyles(variant, className)} {...props} />;
}

const iconTones = {
  success: 'text-[#21744F] hover:bg-[#E7F4ED] focus-visible:outline-[#21744F]',
  info: 'text-[#2563A8] hover:bg-[#E9F1FC] focus-visible:outline-[#2563A8]',
  neutral: 'text-[#66736B] hover:bg-[#EEF2EF] hover:text-[#21744F] focus-visible:outline-[#21744F]',
  danger: 'text-[#66736B] hover:bg-[#FCE8E6] hover:text-[#A33A2B] focus-visible:outline-[#A33A2B]',
};

export type IconButtonProps = Omit<ButtonProps, 'variant'> & {
  'aria-label': string;
  tone?: keyof typeof iconTones;
};

export function IconButton({ tone = 'neutral', className, ...props }: IconButtonProps) {
  return (
    <Button
      variant="plain"
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-lg sm:size-10 lg:size-9 focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40',
        iconTones[tone],
        className
      )}
      {...props}
    />
  );
}
