'use client';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useWmsSession } from '@/features/auth/context/session-context';
import { legacyIdentifierNumber } from '@/lib/numeric-contract';
import type { OutboundDetailTab } from '../utils/outbound-tabs';
export function useOutboundSelection() {
  const params = useSearchParams(),
    router = useRouter(),
    pathname = usePathname();
  const { warehouses, workingWarehouse } = useWmsSession();
  let selected: { id: number; warehouseId: number } | null = null;
  try {
    const id = legacyIdentifierNumber(params.get('orderId') ?? ''),
      warehouseId = legacyIdentifierNumber(params.get('orderWarehouseId') ?? '');
    if (
      (workingWarehouse.id === null || workingWarehouse.id === String(warehouseId)) &&
      warehouses.some((warehouse) => warehouse.id === String(warehouseId))
    )
      selected = { id, warehouseId };
  } catch {
    /* Invalid or absent URL identity does not open a document. */
  }
  const raw = params.get('step');
  const linkedTab = ['overview', 'allocation', 'picking', 'packing'].includes(raw ?? '')
    ? (raw as OutboundDetailTab)
    : undefined;
  const navigate = (next: URLSearchParams) =>
    router.push(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
  return {
    selected,
    linkedTab,
    setSelected: (value: typeof selected) => {
      const next = new URLSearchParams(params);
      if (value) {
        next.set('orderId', String(value.id));
        next.set('orderWarehouseId', String(value.warehouseId));
      } else {
        next.delete('orderId');
        next.delete('orderWarehouseId');
      }
      next.delete('step');
      navigate(next);
    },
    setStep: (tab: OutboundDetailTab) => {
      const next = new URLSearchParams(params);
      next.set('step', tab);
      navigate(next);
    },
  };
}
