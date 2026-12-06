import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { OUTBOUND_ORDER_INCLUDE, STATUS } from '../../../common/constant';
export type Order = Prisma.outbound_ordersGetPayload<{
  include: typeof OUTBOUND_ORDER_INCLUDE;
}>;
export type OrderLine = Order['items'][number];
export const live = (line: OrderLine) =>
  line.allocations.filter(
    (allocation) => allocation.status !== STATUS.RELEASED,
  );
export const safeNo = (code?: string) => code?.trim() || `SO-${randomUUID()}`;
