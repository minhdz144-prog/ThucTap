'use client';

import { useToastError } from '@/hooks/use-toast-error';
import { FILTER_LABEL, PERMISSION } from '@/constants';

import { useMasterDataPermissions } from './use-master-data-permissions';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import type { Sku } from '@/features/master-data/types/master-data.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { type SetStateAction, useCallback, useRef, useState } from 'react';

export function useMasterDataPage() {
  const { can, userId } = useMasterDataPermissions();
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string>(FILTER_LABEL.ALL_CATEGORIES);
  const [error, setError] = useToastError(null);
  const [skuDialog, setSkuDialogState] = useState<{ open: boolean; sku?: Sku }>({
    open: false,
  });
  const editRequest = useRef(0);
  async function setSkuDialog(next: SetStateAction<{ open: boolean; sku?: Sku }>) {
    const request = ++editRequest.current;
    if (typeof next === 'function' || !next.open || !next.sku) {
      setSkuDialogState(next);
      return;
    }
    try {
      const sku = await masterDataService.getSku(next.sku.id);
      if (request === editRequest.current) setSkuDialogState({ open: true, sku });
    } catch (e) {
      if (request === editRequest.current) setError(getWmsErrorMessage(e));
    }
  }
  const [barcodeDialog, setBarcodeDialog] = useState(false);

  const fetchSkus = useCallback(() => masterDataService.getSkus(), []);
  const fetchCategories = useCallback(() => masterDataService.getCategories(), []);
  const fetchUoms = useCallback(() => masterDataService.getUoms(), []);
  const skuResource = useScopedResource(
    `${userId}:global-skus`,
    can(PERMISSION.SKU.READ),
    fetchSkus
  );
  const categoryResource = useScopedResource(
    `${userId}:global-categories`,
    can(PERMISSION.CATEGORY.READ),
    fetchCategories
  );
  const uomResource = useScopedResource(
    `${userId}:global-uoms`,
    can(PERMISSION.UOM.READ),
    fetchUoms
  );
  const skus = skuResource.data ?? [];
  const categories = categoryResource.data ?? [];
  const uoms = uomResource.data ?? [];
  const load = async () => {
    setError(null);
    await Promise.all([skuResource.reload(), categoryResource.reload(), uomResource.reload()]);
  };
  const categoryOptions = [
    { value: FILTER_LABEL.ALL_CATEGORIES, label: FILTER_LABEL.ALL_CATEGORIES },
    ...categories.map((category) => ({ value: String(category.id), label: category.name })),
  ];
  const keyword = query.trim().toLocaleLowerCase('vi');
  const visibleSkus = skus.filter(
    (sku) =>
      (categoryId === FILTER_LABEL.ALL_CATEGORIES || String(sku.categoryId) === categoryId) &&
      `${sku.skuCode} ${sku.name}`.toLocaleLowerCase('vi').includes(keyword)
  );

  return {
    can,
    skus,
    categories,
    uoms,
    query,
    setQuery,
    categoryId,
    setCategoryId,
    loading: skuResource.loading,
    error: error ?? skuResource.error ?? null,
    readError: skuResource.error,
    catalogError: categoryResource.error ?? uomResource.error,
    catalogLoading: categoryResource.loading || uomResource.loading,
    skuDialog,
    setSkuDialog,
    barcodeDialog,
    setBarcodeDialog,
    load,
    categoryOptions,
    visibleSkus,
  };
}
