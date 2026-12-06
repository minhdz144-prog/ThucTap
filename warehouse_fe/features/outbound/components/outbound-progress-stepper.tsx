import { Check } from 'lucide-react';
import type { OrderStatus } from '@/constants';
import { cn } from '@/lib/utils';
import { outboundProgressSteps } from '../utils/outbound-progress';
import type { OutboundDetailTab } from '../utils/outbound-tabs';
export { outboundWorkflowStep } from '../utils/outbound-progress';

export function OutboundProgressStepper({
  status,
  selectedTab,
  disabled,
  onStepClick,
}: {
  status: OrderStatus;
  selectedTab?: OutboundDetailTab;
  disabled?: boolean;
  onStepClick?: (tab: OutboundDetailTab) => void;
}) {
  return (
    <ol aria-label="Tiến trình xuất hàng" className="grid grid-cols-3 gap-2">
      {outboundProgressSteps(status, selectedTab).map((step) => (
        <li key={step.tab} aria-current={step.active ? 'step' : undefined} className="min-w-0">
          <button
            type="button"
            disabled={disabled || !onStepClick}
            onClick={() => onStepClick?.(step.tab)}
            aria-pressed={step.selected}
            className={cn(
              'w-full min-h-11 rounded-lg p-2 text-left focus-visible:outline-2 focus-visible:outline-[#21744F] disabled:cursor-not-allowed',
              step.selected && 'ring-2 ring-[#21744F]'
            )}
          >
            <div className="flex items-center">
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold',
                  step.complete && 'border-[#21744F] bg-[#21744F] text-white',
                  step.active && 'border-[#21744F] bg-[#E7F4ED] text-[#21744F]',
                  !step.complete && !step.active && 'border-[#DDE3DF] bg-white text-[#879189]'
                )}
              >
                {step.complete ? <Check aria-hidden="true" className="size-4" /> : step.number}
              </span>
              {!step.last && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mx-2 h-px flex-1',
                    step.connected ? 'bg-[#21744F]' : 'bg-[#DDE3DF]'
                  )}
                />
              )}
            </div>
            <span className="mt-2 block text-xs font-medium sm:text-sm">
              {step.number}. {step.label}
            </span>
            <span className="mt-1 block text-xs text-[#647068]">
              {step.selected
                ? 'Đang xem'
                : step.complete
                  ? 'Đã hoàn thành'
                  : step.active
                    ? 'Đang xử lý'
                    : 'Xem bước này'}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
