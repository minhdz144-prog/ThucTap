import { ORDER_STATUS, type OrderStatus } from '@/constants';
import type { OutboundDetailTab } from './outbound-tabs';

export function outboundWorkflowStep(status: OrderStatus): number {
  if ([ORDER_STATUS.DRAFT, ORDER_STATUS.ALLOCATED, ORDER_STATUS.SHORTAGE].some((s) => s === status))
    return 1;
  if ([ORDER_STATUS.RESERVED, ORDER_STATUS.PICKING].some((s) => s === status)) return 2;
  if (
    [
      ORDER_STATUS.STAGED,
      ORDER_STATUS.PACKING,
      ORDER_STATUS.PACKED,
      ORDER_STATUS.PARTIALLY_SHIPPED,
    ].some((s) => s === status)
  )
    return 3;
  return status === ORDER_STATUS.SHIPPED ? 4 : 0;
}

const steps = [
  { label: 'Phân bổ', tab: 'allocation' },
  { label: 'Soạn hàng', tab: 'picking' },
  { label: 'Đóng gói & xuất kho', tab: 'packing' },
] as const;

export function outboundProgressSteps(status: OrderStatus, selected?: OutboundDetailTab) {
  const current = outboundWorkflowStep(status);
  return steps.map((step, index) => ({
    ...step,
    number: index + 1,
    complete: current > index + 1,
    active: current === index + 1,
    selected: selected === step.tab,
    connected: current > index + 1,
    last: index === steps.length - 1,
  }));
}
