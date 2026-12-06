'use client';

import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import { PERMISSION, RECORD_STATUS, EMPTY_LINK, EMPTY_PRICE, EMPTY_SUPPLIER } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import type { LinkForm, PriceForm, SupplierForm } from '@/features/suppliers/schemas/suppliers';
import { linkSchema, priceSchema, supplierSchema } from '@/features/suppliers/schemas/suppliers';
import { supplierService } from '@/features/suppliers/services/supplier.service';
import type {
  CreateSupplierPayload,
  SkuSupplier,
  Supplier,
} from '@/features/suppliers/types/supplier.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useEffect, useState } from 'react';

export function useSupplierForm({
  open,
  supplier,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  supplier: Supplier | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can } = useWmsSession();
  const [form, setForm] = useState<SupplierForm>(EMPTY_SUPPLIER);
  const [message, setMessage] = useToastError(null);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!open) return;
      setForm(
        supplier
          ? {
              code: supplier.code,
              name: supplier.name,
              taxCode: supplier.taxCode ?? '',
              contactName: supplier.contactName ?? '',
              contactEmail: supplier.contactEmail ?? '',
              contactPhone: supplier.contactPhone ?? '',
              address: supplier.address ?? '',
              status: supplier.status,
            }
          : EMPTY_SUPPLIER
      );
      setMessage(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, setMessage, supplier]);
  const update = (key: keyof SupplierForm, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const submit = async () => {
    if (!can(supplier ? PERMISSION.SUPPLIER.UPDATE : PERMISSION.SUPPLIER.CREATE)) return;
    const parsed = supplierSchema.safeParse(form);
    if (!parsed.success)
      return setMessage(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.');
    setSubmitting(true);
    setMessage(null);
    const value = parsed.data;
    const optional = (input: string) => input || undefined;
    const payload: CreateSupplierPayload = {
      code: value.code,
      name: value.name,
      status: value.status,
      taxCode: optional(value.taxCode),
      contactName: optional(value.contactName),
      contactEmail: optional(value.contactEmail),
      contactPhone: optional(value.contactPhone),
      address: optional(value.address),
    };
    try {
      if (supplier) {
        await supplierService.updateSupplier(supplier.id, {
          name: payload.name,
          status: payload.status,
          taxCode: payload.taxCode,
          contactName: payload.contactName,
          contactEmail: payload.contactEmail,
          contactPhone: payload.contactPhone,
          address: payload.address,
        });
      } else {
        await supplierService.createSupplier(payload);
      }
      showToastMessage('success', 'Đã lưu thông tin nhà cung cấp.');
      onOpenChange(false);
      onSaved();
    } catch (requestError) {
      setMessage(getWmsErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };
  return { can, form, update, message, submitting, submit };
}

export function useLinkSkuForm({
  supplier,
  onOpenChange,
  onSaved,
}: {
  supplier: Supplier | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can } = useWmsSession();
  const [form, setForm] = useState<LinkForm>(EMPTY_LINK);
  const [message, setMessage] = useToastError(null);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!supplier) return;
      setForm(EMPTY_LINK);
      setMessage(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [setMessage, supplier]);
  const submit = async () => {
    if (!can(PERMISSION.SUPPLIER.CREATE)) return;
    if (!supplier) return;
    const parsed = linkSchema.safeParse(form);
    if (!parsed.success)
      return setMessage(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.');
    const purchasePrice = Number(parsed.data.purchasePrice);
    if (!Number.isFinite(purchasePrice) || purchasePrice < 0)
      return setMessage('Giá nhập phải là số không âm.');
    setSubmitting(true);
    setMessage(null);
    try {
      await supplierService.linkSku({
        skuId: Number(parsed.data.skuId),
        supplierId: supplier.id,
        supplierSkuCode: parsed.data.supplierSkuCode || undefined,
        purchasePrice,
        isPreferred: parsed.data.isPreferred,
      });
      showToastMessage('success', 'Đã lưu bảng giá và liên kết SKU.');
      onOpenChange(false);
      onSaved();
    } catch (requestError) {
      setMessage(getWmsErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };
  return { can, form, setForm, message, submitting, submit };
}

export function usePriceForm({
  open,
  price,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  price: SkuSupplier | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can } = useWmsSession();
  const [form, setForm] = useState<PriceForm>(EMPTY_PRICE);
  const [message, setMessage] = useToastError(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!open) return;
      setForm(
        price
          ? {
              skuId: String(price.skuId),
              supplierId: String(price.supplierId),
              supplierSkuCode: price.supplierSkuCode ?? '',
              purchasePrice: String(price.purchasePrice),
              isPreferred: price.isPreferred,
              status: price.status,
            }
          : EMPTY_PRICE
      );
      setMessage(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, price, setMessage]);

  const submit = async () => {
    if (!can(price ? PERMISSION.SUPPLIER.UPDATE : PERMISSION.SUPPLIER.CREATE)) return;
    const parsed = priceSchema.safeParse(form);
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.');
      return;
    }
    const purchasePrice = Number(parsed.data.purchasePrice);
    if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
      setMessage('Giá nhập phải là số không âm.');
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      if (price) {
        await supplierService.updateSkuSupplier(price.id, {
          supplierSkuCode: parsed.data.supplierSkuCode || undefined,
          purchasePrice,
          isPreferred: parsed.data.isPreferred,
          status: parsed.data.status,
        });
      } else {
        await supplierService.linkSku({
          skuId: Number(parsed.data.skuId),
          supplierId: Number(parsed.data.supplierId),
          supplierSkuCode: parsed.data.supplierSkuCode || undefined,
          purchasePrice,
          isPreferred: parsed.data.isPreferred,
        });
      }
      showToastMessage('success', 'Đã lưu bảng giá và liên kết SKU.');
      onOpenChange(false);
      onSaved();
    } catch (requestError) {
      setMessage(getWmsErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  return { can, form, setForm, message, submitting, submit };
}

export function usePriceListStats(items: SkuSupplier[]) {
  return {
    activeCount: items.filter((item) => item.status === RECORD_STATUS.ACTIVE).length,
    preferredCount: items.filter((item) => item.isPreferred).length,
  };
}
