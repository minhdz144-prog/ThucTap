'use client';
import { useCallback } from 'react';
import { PERMISSION, ORDER_STATUS, UOM_TYPE } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import { catchWeightView } from '../utils/catch-weight';
import { outboundService } from '../services/outbound.service';
import { useCatchWeight } from '../hooks/use-catch-weight';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import type { OutboundOrder } from '../types/outbound.types';
export function useOutboundStockDetails({
  order,
  actions,
}: {
  order: OutboundOrder;
  actions: ReturnType<typeof useOutboundAction>;
}) {
  const { user, can } = useWmsSession();
  const fetch = useCallback(async () => {
    const [allocations, reservations, shortages, packages] = await Promise.all([
      outboundService.allocations(order.id, order.warehouseId),
      outboundService.reservations(order.id, order.warehouseId),
      outboundService.shortages(order.id, order.warehouseId),
      outboundService.packages(order.id, order.warehouseId),
    ]);
    return { allocations, reservations, shortages, packages };
  }, [order.id, order.warehouseId]);
  const r = useScopedResource(
    `${user.id}:${order.warehouseId}:${order.id}:stock`,
    can(PERMISSION.OUTBOUND.READ),
    fetch
  );
  const fetchUoms = useCallback(() => masterDataService.getUoms(), []);
  const u = useScopedResource(
    `${user.id}:weight-uoms`,
    can(PERMISSION.UOM.READ) && order.items.some((l) => l.sku.isCatchWeight),
    fetchUoms
  );
  const weightUoms = (u.data ?? []).filter((i) => i.isActive && i.uomType === UOM_TYPE.WEIGHT);
  const f = useCatchWeight(order, actions, weightUoms);
  const canRelease = [
    ORDER_STATUS.DRAFT,
    ORDER_STATUS.ALLOCATED,
    ORDER_STATUS.SHORTAGE,
    ORDER_STATUS.RESERVED,
  ].some((s) => s === order.status);
  const releaseReservation = (reservationId: number) =>
    actions.run(PERMISSION.OUTBOUND.RELEASE, 'Đã giải phóng khoản giữ.', () =>
      outboundService.releaseOne(order.id, reservationId, order.warehouseId)
    );
  const weightView = catchWeightView(order, can);
  const weightOptions = weightView.lines.map((line) => ({
    value: String(line.id),
    label: `#${line.id} · ${line.sku.name}`,
  }));
  const uomOptions = weightUoms.map((unit) => ({ value: String(unit.id), label: unit.code }));
  const weightDisabled =
    actions.busy ||
    !weightView.allowed ||
    ![ORDER_STATUS.STAGED, ORDER_STATUS.PACKING].some((status) => status === order.status);
  return {
    can,
    r,
    u,
    weightUoms,
    f,
    canRelease,
    releaseReservation,
    weightOptions,
    uomOptions,
    weightDisabled,
    hasWeight: weightView.lines.length > 0,
  };
}
