'use client';
import { useCallback } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { getWmsErrorMessage } from '@/lib/api-error';
import { availabilityService } from '../services/availability.service';
import { availabilityHints, availabilityQueries } from '../utils/availability-view';
import type { OutboundAvailability } from '../types/availability.types';
import type { OutboundDraftLine } from '../types/outbound-draft.types';
import type { Sku } from '@/features/master-data/types/master-data.types';

export function useOutboundAvailability(
  warehouseId: number,
  lines: OutboundDraftLine[],
  skus: Sku[],
  deliveryDate: string
) {
  const { user, can, workingWarehouse } = useWmsSession();
  const allowed =
    can(PERMISSION.OUTBOUND.READ) && can(PERMISSION.INVENTORY.READ) && can(PERMISSION.SKU.READ);
  const key = JSON.stringify(availabilityQueries(warehouseId, lines, deliveryDate));
  const fetch = useCallback(async (): Promise<
    Record<string, { data?: OutboundAvailability; error?: string }>
  > => {
    const queries: ReturnType<typeof availabilityQueries> = JSON.parse(key);
    const scope = {
      userId: user.id,
      warehouseKey: workingWarehouse.key,
      warehouseId: String(warehouseId),
      global: false,
    };
    return Object.fromEntries(
      await Promise.all(
        queries.map(async ({ key, query }) => {
          try {
            return [key, { data: await availabilityService.get(query, scope) }] as const;
          } catch (error) {
            return [key, { error: getWmsErrorMessage(error) }] as const;
          }
        })
      )
    );
  }, [key, warehouseId, user.id, workingWarehouse.key]);
  const resource = useScopedResource(
    `${user.id}:${workingWarehouse.key}:${key}`,
    allowed && key !== '[]',
    fetch
  );
  return {
    hints: availabilityHints(lines, skus, resource.data ?? {}, allowed, resource.loading),
    reload: resource.reload,
  };
}
