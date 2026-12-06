'use client';
import { useSkuLabel } from '../hooks/use-sku-label';
import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { Printer } from 'lucide-react';
import { PERMISSION } from '@/constants';
import { getWmsErrorMessage } from '@/lib/api-error';
import { Button, IconButton } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useMasterDataPermissions } from '../hooks/use-master-data-permissions';
import { type SkuLabel } from '../services/sku-label.service';
import type { Sku } from '../types/master-data.types';

const subscribe = () => () => {};

function ProductLabel({ data }: { data: SkuLabel }) {
  return (
    <div className="wms-product-label grid h-[30mm] w-[50mm] grid-cols-[22mm_1fr] items-center gap-[1mm] overflow-hidden bg-white p-[2mm] text-black">
      {data.qrDataUrl && (
        <Image
          unoptimized
          src={data.qrDataUrl}
          alt={`QR ${data.barcode}`}
          width={300}
          height={300}
          className="h-[22mm] w-[22mm]"
        />
      )}
      <div className="min-w-0 leading-tight">
        <p className="break-all text-[2.5mm] font-bold">{data.skuCode}</p>
        <p className="mt-[1mm] line-clamp-2 text-[2.2mm]">{data.skuName}</p>
        <p className="mt-[1mm] text-[2mm]">
          1 {data.uomCode} = {data.factorToBase ?? '—'} {data.baseUomCode}
        </p>
        <p className="mt-[1mm] break-all font-mono text-[1.7mm]">{data.barcode}</p>
      </div>
    </div>
  );
}

function LabelPrintArea({ data, copies }: { data: SkuLabel; copies: number }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  if (!mounted) return null;
  return createPortal(
    <div data-wms-label-print className="hidden">
      <style>{`@media print {
      @page { size: 50mm 30mm; margin: 0; }
      html, body { margin: 0 !important; padding: 0 !important; width: 50mm !important; }
      body > :not([data-wms-label-print]) { display: none !important; }
      [data-wms-label-print] { display: block !important; }
      .wms-product-label { break-inside: avoid; break-after: page; print-color-adjust: exact; }
      .wms-product-label:last-child { break-after: auto; }
    }`}</style>
      {Array.from({ length: copies }, (_, index) => (
        <ProductLabel key={index} data={data} />
      ))}
    </div>,
    document.body
  );
}

export function SkuLabelButton({ sku }: { sku: Sku }) {
  const { can, userId } = useMasterDataPermissions();
  if (!can(PERMISSION.SKU.READ) || !can(PERMISSION.UOM.READ)) return null;
  return <AuthorizedSkuLabelButton sku={sku} userId={userId} />;
}

function AuthorizedSkuLabelButton({ sku, userId }: { sku: Sku; userId: string }) {
  const {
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
  } = useSkuLabel({ sku, userId });

  return (
    <>
      <IconButton
        tone="neutral"
        aria-label={`In tem ${sku.name}`}
        title="Tem SKU–UOM 50 × 30 mm"
        disabled={!units.length}
        onClick={() => setOpen(true)}
      >
        <Printer className="size-4" />
      </IconButton>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!printing) setOpen(value);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tem SKU–UOM · 50 × 30 mm</DialogTitle>
            <DialogDescription>
              QR sử dụng mã vạch đã lưu. Chọn đúng khổ 50 × 30 mm và tỷ lệ 100% trong hộp thoại in.
            </DialogDescription>
          </DialogHeader>
          <SelectField
            disabled={printing}
            label="Đơn vị trên tem"
            value={uomId}
            options={units.map((unit) => ({
              value: String(unit.uomId),
              label: `${unit.name} (${unit.code})`,
            }))}
            onValueChange={setSelected}
          />
          <TextField
            disabled={printing}
            label="Số tem"
            type="number"
            min={1}
            max={100}
            step={1}
            value={copies}
            onValueChange={setCopies}
            validationError={validCopies ? undefined : 'Nhập số nguyên từ 1 đến 100.'}
          />
          {label.isPending ? (
            <p role="status">Đang tải tem…</p>
          ) : label.error ? (
            <WorkflowFeedback
              error={getWmsErrorMessage(label.error)}
              onRetry={() => void label.refetch()}
            />
          ) : (
            label.data &&
            (label.data.barcode ? (
              <div className="mx-auto border bg-white">
                <ProductLabel data={label.data} />
              </div>
            ) : (
              <p role="status">
                Đơn vị này chưa có mã vạch đang hoạt động. Thêm mã vạch trước khi in tem.
              </p>
            ))
          )}
          <WorkflowFeedback error={printError} />
          <DialogFooter>
            <Button disabled={printing} variant="outline" onClick={() => setOpen(false)}>
              Đóng
            </Button>
            <Button
              disabled={!label.data?.qrDataUrl || !validCopies || label.isFetching || printing}
              onClick={() => void print()}
            >
              <Printer className="size-4" />
              {printing ? 'Đang chuẩn bị…' : 'In tem'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {open && label.data?.qrDataUrl && validCopies && (
        <LabelPrintArea data={label.data} copies={count} />
      )}
    </>
  );
}
