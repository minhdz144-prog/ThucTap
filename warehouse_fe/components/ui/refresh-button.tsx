'use client';

import { RefreshCw } from 'lucide-react';
import { IconButton, type IconButtonProps } from './button';
import { cn } from '@/lib/utils';

export function RefreshButton({
  loading = false,
  disabled,
  'aria-label': label = 'Tải lại danh sách',
  ...props
}: Omit<IconButtonProps, 'aria-label' | 'children'> & {
  'aria-label'?: string;
  loading?: boolean;
}) {
  return (
    <IconButton {...props} aria-label={label} disabled={disabled || loading}>
      <RefreshCw aria-hidden="true" className={cn('size-4', loading && 'animate-spin')} />
    </IconButton>
  );
}
