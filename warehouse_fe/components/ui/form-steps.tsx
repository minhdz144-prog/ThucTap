'use client';

import {
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  type FormEventHandler,
  type ReactNode,
} from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './button';
import { PrimaryButton } from './primary-button';
import { canVisitStep, type FormStepStatus } from '@/lib/form-steps';

const StepContext = createContext({ current: -1, id: 'form-step' });

export function FormStep({ index, children }: { index: number; children: ReactNode }) {
  const { current, id } = useContext(StepContext);
  return (
    <section
      id={`${id}-panel-${index}`}
      aria-labelledby={current === -1 ? undefined : `${id}-step-${index}`}
      data-form-step={index}
      hidden={current !== -1 && current !== index}
      className="space-y-3"
    >
      {children}
    </section>
  );
}

export function SteppedForm({
  steps,
  busy,
  onCancel,
  footer,
  children,
  onSubmit,
}: {
  steps: FormStepStatus[];
  busy?: boolean;
  onCancel?: () => void;
  footer: ReactNode;
  children: ReactNode;
  onSubmit?: FormEventHandler<HTMLFormElement>;
}) {
  const [current, setCurrent] = useState(0);
  const [attempted, setAttempted] = useState<number | null>(null);
  const [visited, setVisited] = useState(() => new Set([0]));
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const last = current === steps.length - 1;
  const move = (target: number) => {
    if (busy) return;
    setCurrent(target);
    setVisited((previous) => new Set([...previous, target]));
    setAttempted(null);
    requestAnimationFrame(() => {
      body.current?.scrollTo({ top: 0 });
      heading.current?.focus();
    });
  };
  const validate = () => {
    setAttempted(current);
    const panel = body.current?.querySelector(`[data-form-step="${current}"]`);
    const fields = panel?.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('input, select, textarea');
    for (const field of fields ?? []) {
      if (!field.checkValidity()) {
        field.reportValidity();
        return false;
      }
    }
    return steps[current].valid;
  };
  return (
    <StepContext value={{ current, id }}>
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          if (!last) {
            if (validate()) move(current + 1);
            return;
          }
          const invalid = steps.findIndex((step) => !step.valid);
          if (invalid !== -1) {
            move(invalid);
            setAttempted(invalid);
            return;
          }
          if (validate()) onSubmit?.(event);
        }}
      >
        <nav
          aria-label="Các bước nhập thông tin"
          className="shrink-0 border-b bg-muted/20 px-3 py-2 sm:px-4"
        >
          <ol
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
          >
            {steps.map((step, index) => (
              <li key={step.title} className="min-w-0">
                <button
                  id={`${id}-step-${index}`}
                  type="button"
                  aria-current={current === index ? 'step' : undefined}
                  aria-controls={`${id}-panel-${index}`}
                  disabled={busy || (index > current && !canVisitStep(steps, index))}
                  onClick={() => move(index)}
                  className={`flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-2 text-left text-xs disabled:opacity-50 sm:px-2 ${current === index ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground'}`}
                >
                  {step.valid && visited.has(index) ? (
                    <CheckCircle2
                      aria-label="Đã điền hợp lệ"
                      className="size-5 shrink-0 text-emerald-600"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px]"
                    >
                      {index + 1}
                    </span>
                  )}
                  <span className="min-w-0 break-words">{step.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div
          ref={body}
          data-slot="dialog-body"
          className="min-h-0 min-w-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4"
        >
          <h3 ref={heading} tabIndex={-1} className="text-sm font-semibold outline-none">
            Bước {current + 1}/{steps.length}: {steps[current].title}
          </h3>
          {children}
          {attempted === current && !steps[current].valid && (
            <p role="alert" className="text-sm text-destructive">
              {steps[current].error || 'Điền đủ thông tin của bước này để tiếp tục.'}
            </p>
          )}
        </div>
        <div
          data-slot="dialog-actions"
          className="shrink-0 space-y-2 border-t bg-[#FAFCFB] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4"
        >
          {last ? (
            <>
              <Button
                type="button"
                variant="link"
                disabled={busy}
                onClick={() => move(current - 1)}
              >
                <ChevronLeft aria-hidden className="size-4" /> Quay lại
              </Button>
              {footer}
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={current ? () => move(current - 1) : onCancel}
              >
                <ChevronLeft aria-hidden className="size-4" />
                {current ? 'Quay lại' : 'Hủy'}
              </Button>
              <PrimaryButton type="submit" disabled={busy}>
                Tiếp tục
                <ChevronRight aria-hidden className="size-4" />
              </PrimaryButton>
            </div>
          )}
        </div>
      </form>
    </StepContext>
  );
}
