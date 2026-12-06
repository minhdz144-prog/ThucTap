'use client';

import { useResourceRefresh } from '@/hooks/use-resource-refresh';
import { useToastError } from '@/hooks/use-toast-error';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { showToastMessage } from '@/lib/toast-message';
import { type SuppliersTab, LANGUAGE, SUPPLIERS_TAB, PERMISSION, RECORD_STATUS } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import type { Sku } from '@/features/master-data/types/master-data.types';
import { supplierService } from '@/features/suppliers/services/supplier.service';
import type { SkuSupplier, Supplier } from '@/features/suppliers/types/supplier.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export function useSuppliersPage() {
  const { can } = useWmsSession();
  const { t } = useTranslation();
  const [tab, setTab] = useState<SuppliersTab>(SUPPLIERS_TAB.SUPPLIERS);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [skus, setSkus] = useState<Sku[]>([]);
  const [prices, setPrices] = useState<SkuSupplier[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useToastError(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [detail, setDetail] = useState<Supplier | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [linkSupplier, setLinkSupplier] = useState<Supplier | null>(null);
  const [priceDialogOpen, setPriceDialogOpen] = useState(false);
  const [editingPrice, setEditingPriceState] = useState<SkuSupplier | null>(null);
  const editRequest = useRef(0);
  const pendingMutation = useRef(false);
  const confirm = useConfirmDialog();
  async function setEditingPrice(price: SkuSupplier | null) {
    const request = ++editRequest.current;
    if (!price) {
      setEditingPriceState(null);
      return;
    }
    try {
      const fresh = await supplierService.getSkuSupplier(price.id);
      if (request === editRequest.current) setEditingPriceState(fresh);
    } catch (e) {
      if (request === editRequest.current) setError(getWmsErrorMessage(e));
    }
  }

  const loadRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    setLoading(true);
    setError(null);
    try {
      const [supplierItems, skuItems, priceItems] = await Promise.all([
        can(PERMISSION.SUPPLIER.READ) ? supplierService.getSuppliers(query) : [],
        can(PERMISSION.SKU.READ) ? masterDataService.getSkus() : [],
        can(PERMISSION.SUPPLIER.READ)
          ? supplierService.getSkuSuppliers({ includeInactive: true })
          : [],
      ]);
      if (request !== loadRequest.current) return;
      setSuppliers(supplierItems);
      setSkus(skuItems);
      setPrices(priceItems);
    } catch (requestError) {
      if (request === loadRequest.current) setError(getWmsErrorMessage(requestError));
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [can, query, setError]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  useResourceRefresh(can(PERMISSION.SUPPLIER.READ) || can(PERMISSION.SKU.READ), load);

  const handleDetail = async (supplier: Supplier) => {
    setDetail(supplier);
    setDetailLoading(true);
    try {
      setDetail(await supplierService.getSupplier(supplier.id));
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      setDetailLoading(false);
    }
  };

  const activeCount = suppliers.filter(
    (supplier) => supplier.status === RECORD_STATUS.ACTIVE
  ).length;
  const withContactCount = suppliers.filter(
    (supplier) => supplier.contactEmail || supplier.contactPhone
  ).length;
  const filteredPrices = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase(LANGUAGE.VI);
    if (!keyword) return prices;
    return prices.filter((price) =>
      [
        price.sku?.skuCode,
        price.sku?.name,
        price.supplier?.code,
        price.supplier?.name,
        price.supplierSkuCode,
      ].some((value) => value?.toLocaleLowerCase(LANGUAGE.VI).includes(keyword))
    );
  }, [prices, query]);

  const deactivateSupplier = async (supplier: Supplier) => {
    if (!can(PERMISSION.SUPPLIER.UPDATE) || pendingMutation.current) return;
    pendingMutation.current = true;
    try {
      if (
        !(await confirm(`Vô hiệu hóa nhà cung cấp “${supplier.name}”?`, {
          id: `supplier:${supplier.id}`,
          destructive: true,
          confirmLabel: 'Vô hiệu hóa',
        }))
      )
        return;
      await supplierService.deactivateSupplier(supplier.id);
      showToastMessage('success', 'Đã vô hiệu hóa nhà cung cấp.');
      await load();
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      pendingMutation.current = false;
    }
  };

  const deactivatePrice = async (price: SkuSupplier) => {
    if (!can(PERMISSION.SUPPLIER.UPDATE) || pendingMutation.current) return;
    pendingMutation.current = true;
    try {
      if (
        !(await confirm('Vô hiệu hóa dòng bảng giá này?', {
          id: `price:${price.id}`,
          destructive: true,
          description: `${price.sku?.skuCode ?? `#${price.skuId}`} · ${price.supplier?.name ?? `#${price.supplierId}`}`,
          confirmLabel: 'Vô hiệu hóa',
        }))
      )
        return;
      await supplierService.deactivateSkuSupplier(price.id);
      showToastMessage('success', 'Đã vô hiệu hóa dòng bảng giá.');
      await load();
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      pendingMutation.current = false;
    }
  };

  return {
    can,
    t,
    tab,
    setTab,
    suppliers,
    skus,
    prices,
    query,
    setQuery,
    loading,
    error,
    createOpen,
    setCreateOpen,
    editingSupplier,
    setEditingSupplier,
    detail,
    setDetail,
    detailLoading,
    linkSupplier,
    setLinkSupplier,
    priceDialogOpen,
    setPriceDialogOpen,
    editingPrice,
    setEditingPrice,
    load,
    handleDetail,
    activeCount,
    withContactCount,
    filteredPrices,
    deactivateSupplier,
    deactivatePrice,
  };
}
