'use client';

import { DateTimeInput } from '@/components/ui/datetime-input';
import { Checkbox, type CheckboxProps } from '@/components/ui/checkbox';
import { FilterSelect, type FilterSelectOption } from '@/components/ui/filter-select';
import { FormField } from '@/components/ui/form-field';
import { Input, type InputProps } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useId, type ReactNode } from 'react';

interface FieldProps {
  label: ReactNode;
  labelClassName?: string;
  onValueChange: (value: string) => void;
  validationError?: string;
}

export type TextFieldProps = Omit<InputProps, 'onChange'> & FieldProps & { futureOnly?: boolean };

export function TextField({
  label,
  labelClassName,
  onValueChange,
  required,
  disabled,
  type = 'text',
  className,
  futureOnly,
  validationError,
  ...props
}: TextFieldProps) {
  const errorId = useId();
  const accessible = {
    ...props,
    'aria-invalid': Boolean(validationError) || props['aria-invalid'],
    'aria-describedby':
      [props['aria-describedby'], validationError ? errorId : undefined]
        .filter(Boolean)
        .join(' ') || undefined,
  };
  return (
    <FormField label={label} required={required} className={labelClassName}>
      {type === 'date' || type === 'datetime-local' || type === 'time' ? (
        <DateTimeInput
          type={type as 'date' | 'datetime-local' | 'time'}
          futureOnly={futureOnly}
          required={required && !disabled}
          disabled={disabled}
          onValueChange={onValueChange}
          className={cn('mt-1.5 disabled:bg-[#F2F3F2]', className)}
          {...accessible}
        />
      ) : (
        <Input
          type={type}
          required={required && !disabled}
          disabled={disabled}
          onChange={(event) => onValueChange(event.target.value)}
          className={cn('mt-1.5 disabled:bg-[#F2F3F2]', className)}
          {...accessible}
        />
      )}
      {validationError && (
        <span id={errorId} role="alert" className="mt-1 block text-xs text-destructive">
          {validationError}
        </span>
      )}
    </FormField>
  );
}

export type PositiveIntegerFieldProps = Omit<
  TextFieldProps,
  'type' | 'min' | 'step' | 'inputMode'
> & {
  errorMessage?: string;
};

const blockedIntegerKeys = new Set(['.', ',', 'e', 'E', '+', '-']);

export function PositiveIntegerField({
  value,
  className,
  errorMessage = 'Giá trị phải là số nguyên lớn hơn 0.',
  onKeyDown,
  onPaste,
  ...props
}: PositiveIntegerFieldProps) {
  const normalizedValue = String(value ?? '').trim();
  const hasInvalidValue =
    normalizedValue !== '' && (!/^\d+$/.test(normalizedValue) || Number(normalizedValue) <= 0);

  return (
    <div>
      <TextField
        {...props}
        value={value}
        type="number"
        min="1"
        step="1"
        inputMode="numeric"
        aria-invalid={hasInvalidValue}
        className={cn(hasInvalidValue && 'border-[#A33A2B] focus:border-[#A33A2B]', className)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (!event.defaultPrevented && blockedIntegerKeys.has(event.key)) {
            event.preventDefault();
          }
        }}
        onPaste={(event) => {
          onPaste?.(event);
          if (
            !event.defaultPrevented &&
            !/^\d+$/.test(event.clipboardData.getData('text').trim())
          ) {
            event.preventDefault();
          }
        }}
      />
      {hasInvalidValue && (
        <span role="alert" className="mt-1 block text-xs font-medium text-[#A33A2B]">
          {errorMessage}
        </span>
      )}
    </div>
  );
}

export type SelectOption = FilterSelectOption;

export type SelectFieldProps = FieldProps & {
  onOpenChange?: (open: boolean) => void;
  options: SelectOption[];
  value: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  name?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
};

export function SelectField({
  label,
  labelClassName,
  onValueChange,
  options,
  onOpenChange,
  value,
  placeholder,
  required,
  disabled,
  className,
  id,
  name,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  validationError,
}: SelectFieldProps) {
  const errorId = useId();
  const accessibleLabel = typeof label === 'string' ? label : 'Lựa chọn';
  return (
    <FormField label={label} required={required} className={labelClassName}>
      <FilterSelect
        label={accessibleLabel}
        value={value}
        options={options}
        placeholder={placeholder}
        onChange={onValueChange}
        onOpenChange={onOpenChange}
        disabled={disabled}
        id={id}
        name={name}
        ariaDescribedBy={
          [ariaDescribedBy, validationError ? errorId : undefined].filter(Boolean).join(' ') ||
          undefined
        }
        invalid={Boolean(validationError) || ariaInvalid}
        className={cn('mt-1.5 w-full min-w-0 disabled:bg-[#F2F3F2]', className)}
      />
      {validationError && (
        <span id={errorId} role="alert" className="mt-1 block text-xs text-destructive">
          {validationError}
        </span>
      )}
    </FormField>
  );
}

export type CheckboxFieldProps = Omit<CheckboxProps, 'onChange'> & {
  label: ReactNode;
  labelClassName?: string;
  onCheckedChange: (checked: boolean) => void;
};

export function CheckboxField({
  label,
  labelClassName,
  onCheckedChange,
  ...props
}: CheckboxFieldProps) {
  return (
    <label className={cn('inline-flex items-center gap-2', labelClassName)}>
      <Checkbox onChange={(event) => onCheckedChange(event.target.checked)} {...props} />
      {label}
    </label>
  );
}
