import { cn } from '@/lib/utils';
import { createElement, type ComponentPropsWithoutRef } from 'react';

const shadows = {
  none: '',
  subtle: 'shadow-[0_1px_3px_rgba(22,50,35,0.04)]',
  default: 'shadow-[0_1px_3px_rgba(22,50,35,0.06)]',
};

const surfaces = {
  default: 'border-[#E1E6E3] bg-white',
  muted: 'border-[#E1E6E3] bg-[#FAFCFB]',
  theme: 'border-border bg-card',
};

type CardTag = 'div' | 'section' | 'article' | 'form' | 'fieldset' | 'details' | 'p';

export type CardProps<TTag extends CardTag = 'div'> = ComponentPropsWithoutRef<TTag> & {
  as?: TTag;
  shadow?: keyof typeof shadows;
  surface?: keyof typeof surfaces;
};

export function Card<TTag extends CardTag = 'div'>({
  as,
  shadow = 'none',
  surface = 'default',
  className,
  ...props
}: CardProps<TTag>) {
  return createElement(as ?? 'div', {
    ...props,
    'data-slot': 'card',
    className: cn('rounded-lg border', surfaces[surface], shadows[shadow], className),
  });
}
