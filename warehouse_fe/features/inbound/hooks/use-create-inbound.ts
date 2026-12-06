'use client';
import { inboundCreateSteps } from '../schemas/inbound-form-steps';
import { legacyDecimalNumber } from '@/lib/numeric-contract';

import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import { PERMISSION } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import { grnDraftSchema } from '@/features/inbound/schemas/inbound';
import { inboundService } from '@/features/inbound/services/inbound.service';
import type { Receipt } from '@/features/inbound/types/inbound.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useCallback, useRef, useState } from 'react';
import { isOutboundContextCurrent } from '@/hooks/use-warehouse-action';

export interface GrnFormLine {
  key: number;
  skuId: string;
  uomId: string;
  expectedQuantity: string;
  lotNo: string;
  manufacturedAt: string;
  expiryDate: string;
  note: string;
}

const emptyLine = (key: number): GrnFormLine => ({
  key,
  skuId: '',
  uomId: '',
  expectedQuantity: '',
  lotNo: '',
  manufacturedAt: '',
  expiryDate: '',
  note: '',
});

export function useCreateInbound({
  warehouseId,
  onCreated,
}: {
  warehouseId: string;
  onCreated: (receipt: Receipt) => void;
}) {
  const { can, user } = useWmsSession();
  const pending = useRef(false);
  const [open, setOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const selectedWarehouseId = warehouseId;
  const [receiptNo, setReceiptNo] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<GrnFormLine[]>([emptyLine(1)]);
  const fetchOptions = useCallback(
    () => inboundService.getReceiptOptions(Number(supplierId)),
    [supplierId]
  );
  const optionResource = useScopedResource(
    `${user.id}:${warehouseId}:receipt-options:${supplierId}`,
    open && Boolean(supplierId) && can(PERMISSION.INBOUND.CREATE),
    fetchOptions
  );
  const options = optionResource.data ?? [];
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useToastError(null);
  const nextKey = useRef(2);
  const canCreate = can(PERMISSION.INBOUND.CREATE) && Boolean(warehouseId);
  const draftValidation = grnDraftSchema.safeParse({
    supplierId,
    warehouseId: selectedWarehouseId,
    receiptNo,
    note,
    items: lines,
  });
  const canSubmit =
    draftValidation.success &&
    lines.every((line) => {
      const sku = options.find((option) => String(option.skuId) === line.skuId);
      return (
        sku &&
        sku.uoms.some((uom) => String(uom.id) === line.uomId) &&
        (!sku.isLotTracked || Boolean(line.lotNo.trim())) &&
        (!sku.isExpiryTracked || Boolean(line.expiryDate))
      );
    });

  const changeSupplier = (value: string) => {
    setSupplierId(value);
    setLines([emptyLine(nextKey.current++)]);
    setError(null);
  };
  const updateLine = (key: number, patch: Partial<GrnFormLine>) => {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };
  const addLine = () => setLines((current) => [...current, emptyLine(nextKey.current++)]);
  const removeLine = (key: number) =>
    setLines((current) => current.filter((line) => line.key !== key));

  const submit = async () => {
    if (
      !canCreate ||
      submitting ||
      pending.current ||
      !isOutboundContextCurrent(user.id, Number(warehouseId))
    )
      return;
    for (const line of lines) {
      const sku = options.find((option) => String(option.skuId) === line.skuId);
      if (sku?.isLotTracked && !line.lotNo.trim()) {
        setError('SKU theo lô cần nhập mã lô.');
        return;
      }
      if (sku?.isExpiryTracked && !line.expiryDate) {
        setError('SKU theo hạn dùng cần nhập hạn sử dụng.');
        return;
      }
    }
    const parsed = grnDraftSchema.safeParse({
      supplierId,
      warehouseId: selectedWarehouseId,
      receiptNo,
      note,
      items: lines.map(
        ({
          skuId,
          uomId,
          expectedQuantity,
          lotNo,
          manufacturedAt,
          expiryDate,
          note: lineNote,
        }) => ({
          skuId,
          uomId,
          expectedQuantity,
          lotNo,
          manufacturedAt,
          expiryDate,
          note: lineNote,
        })
      ),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Phiếu nhập chưa hợp lệ.');
      return;
    }
    pending.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await Promise.all(
        parsed.data.items.map((item) =>
          inboundService.validateLot({
            skuId: Number(item.skuId),
            lotNo: item.lotNo || undefined,
            manufacturedAt: item.manufacturedAt || undefined,
            expiryDate: item.expiryDate || undefined,
          })
        )
      );
      if (!isOutboundContextCurrent(user.id, Number(warehouseId))) return;
      const receipt = await inboundService.createReceipt({
        supplierId: Number(parsed.data.supplierId),
        warehouseId: Number(parsed.data.warehouseId),
        ...(parsed.data.receiptNo ? { receiptNo: parsed.data.receiptNo } : {}),
        ...(parsed.data.note ? { note: parsed.data.note } : {}),
        items: parsed.data.items.map((item) => ({
          skuId: Number(item.skuId),
          uomId: Number(item.uomId),
          expectedQuantity: legacyDecimalNumber(item.expectedQuantity),
          ...(item.lotNo ? { lotNo: item.lotNo } : {}),
          ...(item.manufacturedAt ? { manufacturedAt: item.manufacturedAt } : {}),
          ...(item.expiryDate ? { expiryDate: item.expiryDate } : {}),
          ...(item.note ? { note: item.note } : {}),
        })),
      });
      setOpen(false);
      setSupplierId('');
      setReceiptNo('');
      setNote('');
      setLines([emptyLine(nextKey.current++)]);
      if (isOutboundContextCurrent(user.id, Number(warehouseId))) {
        showToastMessage('success', `Đã tạo phiếu nhập ${receipt.receiptNo}.`);
        onCreated(receipt);
      }
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };

  return {
    open,
    setOpen,
    supplierId,
    changeSupplier,
    selectedWarehouseId,
    receiptNo,
    setReceiptNo,
    note,
    setNote,
    lines,
    options,
    loadingOptions: optionResource.loading,
    submitting,
    error: error ?? optionResource.error,
    canCreate,
    canSubmit,
    draftValidation,
    steps: inboundCreateSteps(draftValidation, canSubmit),
    updateLine,
    addLine,
    removeLine,
    submit,
  };
}
