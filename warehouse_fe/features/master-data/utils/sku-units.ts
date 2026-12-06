import type { Sku } from '../types/master-data.types';

export function fixedSkuUnits(sku?: Sku) {
  return (sku?.units ?? []).filter(
    (unit) => unit.isActive && unit.conversionType === 'FIXED' && Number(unit.factorToBase) > 0
  );
}

export function baseSkuUnit(sku?: Sku) {
  return fixedSkuUnits(sku).find((unit) => unit.isBase);
}
