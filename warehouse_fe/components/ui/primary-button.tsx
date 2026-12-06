'use client';

import { Button, type ButtonProps } from '@/components/ui/button';

export function PrimaryButton(props: Omit<ButtonProps, 'variant'>) {
  return <Button variant="primary" {...props} />;
}
