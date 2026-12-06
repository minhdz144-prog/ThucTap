import type { ComponentPropsWithRef } from 'react';
export type DateTimeInputProps = Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  type?: 'date' | 'datetime-local' | 'time';
  futureOnly?: boolean;
  onValueChange?: (value: string) => void;
};
