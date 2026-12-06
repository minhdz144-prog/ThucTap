'use client';
import { GLOBAL_API_SCOPE } from '@/lib/api-warehouse';
import { useQuery } from '@tanstack/react-query';
import { useWmsSession } from '@/features/auth/context/session-context';
import { masterDataService } from '../services/master-data.service';
import type { Sku } from '../types/master-data.types';
import { baseSkuUnit, fixedSkuUnits } from '../utils/sku-units';
export function useSkuQuantityPreview({
  sku,
  uomId,
  quantity,
}: {
  sku?: Sku;
  uomId: string;
  quantity: string;
}) {
  const { user } = useWmsSession();
  const units = fixedSkuUnits(sku);
  const selected =
    units.find((unit) => String(unit.uomId) === uomId) ?? (!uomId ? baseSkuUnit(sku) : undefined);
  const value = Number(quantity);
  const preview = useQuery({
    queryKey: [
      'api',
      user.id,
      GLOBAL_API_SCOPE,
      'uom-preview',
      sku?.id,
      selected?.uomId,
      selected?.factorToBase,
      quantity,
    ],
    enabled: Boolean(sku && selected && quantity.trim() && Number.isFinite(value) && value > 0),
    queryFn: () =>
      masterDataService.convertExact({ skuId: sku!.id, fromUomId: selected!.uomId, quantity }),
    staleTime: 0,
    retry: false,
  });
  return { units, selected, preview };
}
