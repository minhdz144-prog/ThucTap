'use client';

import { useScopedResource } from '@/hooks/use-scoped-resource';
import { useToastError } from '@/hooks/use-toast-error';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { showToastMessage } from '@/lib/toast-message';
import { PERMISSION } from '@/constants';

import { useWmsSession } from '@/features/auth/context/session-context';
import { inboundService } from '@/features/inbound/services/inbound.service';
import type { OpeningStockPreview } from '@/features/inbound/types/inbound.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useCallback, useRef, useState } from 'react';

export function useOpeningStock() {
  const { can, workingWarehouse, user } = useWmsSession();
  const [selectedWarehouseId, setWarehouseId] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<OpeningStockPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useToastError(null);
  const [success, setSuccess] = useState<string | null>(null);
  const pending = useRef(false);
  const confirm = useConfirmDialog();
  const allowed = can(PERMISSION.STOCK.ADJUST);

  const fetchWarehouses = useCallback(() => inboundService.getOpeningWarehouses(), []);
  const warehouseOptions = useScopedResource(
    `${user.id}:${workingWarehouse.key}:opening-warehouses`,
    allowed,
    fetchWarehouses
  );
  const warehouses = warehouseOptions.data ?? [];
  const warehouseId =
    selectedWarehouseId ||
    (workingWarehouse.id && warehouses.some((item) => String(item.id) === workingWarehouse.id)
      ? workingWarehouse.id
      : String(warehouses[0]?.id ?? ''));

  const handlePreview = async () => {
    if (!file || !warehouseId || busy || pending.current) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      setPreview(await inboundService.previewOpeningStock(file, Number(warehouseId)));
    } catch (requestError) {
      setPreview(null);
      setError(getWmsErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (!allowed || !preview?.canImport || !batchCode.trim() || busy || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      if (
        !(await confirm(`Nhập ${preview.totalRows} dòng tồn đầu kỳ vào kho đã chọn?`, {
          id: `opening-stock:${warehouseId}:${batchCode.trim()}`,
          description: 'Tồn kho sẽ được cộng ngay.',
          confirmLabel: 'Nhập tồn đầu kỳ',
        }))
      )
        return;
      setError(null);
      setSuccess(null);
      const result = await inboundService.importOpeningStock({
        batchCode: batchCode.trim(),
        warehouseId: Number(warehouseId),
        items: preview.rows.flatMap((row) => (row.item ? [row.item] : [])),
      });
      const message = `Đã nhập ${result.totalItemsImported} dòng với mã đợt ${result.batchCode}.`;
      setSuccess(message);
      showToastMessage('success', message);
      setPreview(null);
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return {
    warehouses,
    warehouseId,
    setWarehouseId,
    batchCode,
    setBatchCode,
    file,
    setFile,
    fileInput,
    preview,
    setPreview,
    busy,
    loading: warehouseOptions.loading,
    error: error ?? warehouseOptions.error,
    setError,
    setSuccess,
    success,
    allowed,
    handlePreview,
    handleImport,
  };
}
