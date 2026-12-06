'use client';
import { outboundCreateSteps } from '../schemas/outbound-form-steps';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useWarehouseCatalogs } from '@/hooks/use-warehouse-catalogs';
import { useOutboundAvailability } from './use-outbound-availability';
import { useOutboundCreate } from '../hooks/use-outbound-create';
import type { OutboundOrder } from '../types/outbound.types';
export function useOutboundCreateForm({
  warehouseId,
  onCreated,
  original,
  onBusyChange,
}: {
  warehouseId: number;
  onCreated: (order: OutboundOrder) => void;
  original?: OutboundOrder;
  onBusyChange: (busy: boolean) => void;
}) {
  const { can } = useWmsSession();
  const options = useWarehouseCatalogs(warehouseId);
  const f = useOutboundCreate(warehouseId, options.activeSkus, onCreated, original);
  const ready =
    can(PERMISSION.SKU.READ) &&
    !options.skus.loading &&
    !options.skus.error &&
    options.activeSkus.length > 0;
  const steps = outboundCreateSteps(f.form, f.lines, options.activeSkus, ready);
  const submit = () => {
    if (ready && !f.busy) {
      onBusyChange(true);
      void f.submit().finally(() => onBusyChange(false));
    }
  };
  const availability = useOutboundAvailability(
    warehouseId,
    f.lines,
    options.activeSkus,
    f.form.deliveryDate
  );
  return { can, options, f, ready, steps, submit, availability };
}
