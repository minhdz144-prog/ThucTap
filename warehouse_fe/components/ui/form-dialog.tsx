'use client';

import { DialogContent } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { ComponentProps, FormEventHandler, ReactNode } from 'react';
import { SteppedForm } from './form-steps';
import type { FormStepStatus } from '@/lib/form-steps';

type FormDialogContentProps = Omit<ComponentProps<typeof DialogContent>, 'title' | 'onSubmit'> & {
  header: ReactNode;
  footer: ReactNode;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  steps?: FormStepStatus[];
  busy?: boolean;
  onCancel?: () => void;
};

/** Keep actions reachable while only the form fields scroll. */
export function FormDialogContent({
  header,
  footer,
  children,
  className,
  onSubmit,
  steps,
  busy,
  onCancel,
  ...props
}: FormDialogContentProps) {
  const fieldsAndActions = (
    <>
      <div
        data-slot="dialog-body"
        className="min-h-0 min-w-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4"
      >
        {children}
      </div>
      <div
        data-slot="dialog-actions"
        className="shrink-0 border-t border-[#E1E6E3] bg-[#FAFCFB] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4"
      >
        {footer}
      </div>
    </>
  );

  return (
    <DialogContent
      {...props}
      className={cn(
        'flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-xl border-[#E1E6E3] bg-white p-0 sm:p-0 sm:rounded-xl',
        className
      )}
    >
      <div className="shrink-0 border-b border-[#E1E6E3] px-3 py-3 pr-12 text-left sm:px-4 sm:pr-12 [&>div]:text-left">
        {header}
      </div>
      {steps?.length ? (
        <SteppedForm
          steps={steps}
          busy={busy}
          onCancel={onCancel}
          footer={footer}
          onSubmit={onSubmit}
        >
          {children}
        </SteppedForm>
      ) : onSubmit ? (
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          {fieldsAndActions}
        </form>
      ) : (
        fieldsAndActions
      )}
    </DialogContent>
  );
}
