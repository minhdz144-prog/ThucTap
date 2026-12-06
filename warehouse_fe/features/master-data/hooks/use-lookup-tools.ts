'use client';

import { useToastError } from '@/hooks/use-toast-error';
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { PERMISSION, SKU_STATUS } from '@/constants';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { getWmsErrorMessage } from '@/lib/api-error';
import { positiveQuantityText } from '@/lib/numeric-contract';
import { masterDataService } from '../services/master-data.service';
import { useMasterDataPermissions } from './use-master-data-permissions';
import { findMasterDataSkus } from '../utils/lookup';
import type { Sku, Uom } from '../types/master-data.types';

export function useLookupTools({ skus, uoms }: { skus: Sku[]; uoms: Uom[] }) {
  const { can, userId } = useMasterDataPermissions();
  const [code, setCode] = useState('');
  const [lookup, setLookup] = useState<Sku[]>();
  const [skuId, setSkuId] = useState('');
  const [fromUomId, setFromUomId] = useState('');
  const [toUomId, setToUomId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [conversion, setConversion] =
    useState<Awaited<ReturnType<typeof masterDataService.convertExact>>>();
  const [error, setError] = useToastError(undefined);
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const pending = useRef(false);
  const fetchTargets = useCallback(() => masterDataService.getBarcodeTargets(), []);
  const canConvert = can(PERMISSION.SKU.READ) && can(PERMISSION.UOM.READ);
  // This existing options endpoint requires BARCODE.CREATE; never call it with READ alone.
  const targets = useScopedResource(
    `${userId}:global-conversion-targets`,
    canConvert && can(PERMISSION.BARCODE.CREATE),
    fetchTargets
  );
  const configuredUnits = targets.data?.find((target) => String(target.skuId) === skuId)?.units;
  const units = can(PERMISSION.BARCODE.CREATE)
    ? (configuredUnits ?? [])
    : uoms.map((uom) => ({ uomId: uom.id, uomCode: uom.code, uomName: uom.name }));
  const conversionSkus = can(PERMISSION.BARCODE.CREATE)
    ? (targets.data ?? []).map((target) => ({
        id: target.skuId,
        skuCode: target.skuCode,
        name: target.skuName,
      }))
    : skus.filter((sku) => sku.status === SKU_STATUS.ACTIVE);
  useEffect(
    () => () => {
      sequence.current++;
      pending.current = false;
    },
    [userId]
  );
  function changeConversion(set: Dispatch<SetStateAction<string>>, value: string) {
    sequence.current++;
    pending.current = false;
    setBusy(false);
    setConversion(undefined);
    setError(undefined);
    set(value);
  }
  function scan() {
    if (!can(PERMISSION.SKU.READ)) return;
    const value = code.trim();
    setError(!value || value.length > 200 ? 'Nhập mã hoặc tên nông sản hợp lệ.' : undefined);
    setLookup(value && value.length <= 200 ? findMasterDataSkus(skus, value) : undefined);
  }
  async function convert() {
    if (!canConvert || pending.current || targets.loading) return;
    const request = ++sequence.current;
    pending.current = true;
    setBusy(true);
    setConversion(undefined);
    setError(undefined);
    try {
      if (
        !conversionSkus.some((sku) => String(sku.id) === skuId) ||
        !units.some((unit) => String(unit.uomId) === fromUomId) ||
        (toUomId && !units.some((unit) => String(unit.uomId) === toUomId))
      ) {
        throw new Error('Chọn SKU và đơn vị tính hợp lệ.');
      }
      const result = await masterDataService.convertExact({
        skuId,
        fromUomId,
        toUomId: toUomId || undefined,
        quantity: positiveQuantityText(quantity),
      });
      if (request === sequence.current) setConversion(result);
    } catch (e) {
      if (request === sequence.current) setError(getWmsErrorMessage(e));
    } finally {
      if (request === sequence.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  }
  return {
    can,
    canConvert,
    code,
    setCode: (value: string) => {
      setCode(value);
      setLookup(undefined);
    },
    lookup,
    skuId,
    setSkuId: (value: string) => {
      changeConversion(setSkuId, value);
      setFromUomId('');
      setToUomId('');
    },
    fromUomId,
    setFromUomId: (value: string) => changeConversion(setFromUomId, value),
    toUomId,
    setToUomId: (value: string) => changeConversion(setToUomId, value),
    quantity,
    setQuantity: (value: string) => changeConversion(setQuantity, value),
    conversion,
    error,
    busy,
    targets,
    units,
    conversionSkus,
    scan,
    convert,
  };
}
