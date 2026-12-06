import { ORDER_STATUS, type OrderStatus } from '@/constants';
export type OutboundDetailTab = 'overview' | 'allocation' | 'picking' | 'packing';
export function outboundWorkflowTab(status?: OrderStatus): OutboundDetailTab {
  if (status === ORDER_STATUS.CANCELLED) return 'overview';
  if (status === ORDER_STATUS.RESERVED || status === ORDER_STATUS.PICKING) return 'picking';
  if (
    [
      ORDER_STATUS.STAGED,
      ORDER_STATUS.PACKING,
      ORDER_STATUS.PACKED,
      ORDER_STATUS.PARTIALLY_SHIPPED,
      ORDER_STATUS.SHIPPED,
    ].some((value) => value === status)
  )
    return 'packing';
  return 'allocation';
}
