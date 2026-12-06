'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GLOBAL_API_SCOPE } from '@/lib/api-warehouse';
import { getWmsErrorMessage } from '@/lib/api-error';
import { skuLabelService } from '../services/sku-label.service';
import type { Sku } from '../types/master-data.types';
export function useSkuLabel({ sku, userId }: { sku: Sku; userId: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const [copies, setCopies] = useState('1');
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string>();
  const units = (sku.units ?? []).filter((unit) => unit.isActive && unit.factorToBase !== null);
  const uomId = units.some((unit) => String(unit.uomId) === selected)
    ? selected
    : String(units.find((unit) => unit.isBase)?.uomId ?? units[0]?.uomId ?? '');
  const label = useQuery({
    queryKey: ['api', userId, GLOBAL_API_SCOPE, 'sku-label', String(sku.id), uomId],
    enabled: open && Boolean(uomId),
    queryFn: ({ signal }) => skuLabelService.get(String(sku.id), uomId, signal),
    staleTime: 0,
  });
  const count = /^\d+$/.test(copies) ? Number(copies) : 0;
  const validCopies = Number.isInteger(count) && count >= 1 && count <= 100;
  const print = async () => {
    if (!label.data?.barcode || !label.data.qrDataUrl || !validCopies || printing) return;
    setPrintError(undefined);
    setPrinting(true);
    try {
      await Promise.all(
        Array.from(document.querySelectorAll<HTMLImageElement>('[data-wms-label-print] img')).map(
          (image) => image.decode()
        )
      );
      window.print();
    } catch (error) {
      setPrintError(getWmsErrorMessage(error));
    } finally {
      setPrinting(false);
    }
  };
  return {
    open,
    setOpen,
    setSelected,
    copies,
    setCopies,
    printing,
    printError,
    units,
    uomId,
    label,
    count,
    validCopies,
    print,
  };
}
