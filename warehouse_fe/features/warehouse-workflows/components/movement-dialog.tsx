'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { FormField } from '@/components/ui/form-field';

import {
  CheckCircle2,
  LoaderCircle,
  MapPin,
  Package,
  Sparkles,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FilterSelect } from '@/components/ui/filter-select';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { Button } from '@/components/ui/button';
import { useStockMovement } from '@/features/warehouse-workflows/hooks/use-stock-movement';
import type { WorkflowKind } from '@/features/warehouse-workflows/types/warehouse-workflow.types';
import { MovementLotSelect } from './movement-lot-select';

export function MovementDialog({
  kind,
  open,
  onOpenChange,
}: {
  kind: WorkflowKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const {
    form,
    busy,
    error,
    success,
    suggested,
    warehouses,
    skus,
    binLocations,
    loadingOptions,
    isPutaway,
    set,
    setLot,
    valid,
    canSuggest,
    handleLocationChange,
    submit,
    suggest,
    close,
  } = useStockMovement(kind, onOpenChange);
  return (
    <Dialog open={open} onOpenChange={close}>
      <FormDialogContent
        className="sm:max-w-xl"
        header={
          <DialogHeader>
            <DialogTitle>
              {isPutaway ? 'Cất hàng lên kệ' : 'Tạo phiếu chuyển kho nội bộ'}
            </DialogTitle>
            <DialogDescription>
              {isPutaway
                ? 'Xác nhận chuyển hàng từ khu nhận vào một ô kệ.'
                : 'Tạo yêu cầu điều chuyển giữa hai ô kệ trong kho.'}
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            {success ? (
              <PrimaryButton onClick={close}>Đóng</PrimaryButton>
            ) : (
              <>
                <Button variant="outline" type="button" disabled={busy} onClick={close}>
                  Hủy
                </Button>
                <PrimaryButton disabled={!valid || busy} onClick={submit}>
                  {busy && <LoaderCircle className="size-4 animate-spin" />}
                  {isPutaway ? 'Xác nhận cất hàng' : 'Tạo phiếu chuyển'}
                </PrimaryButton>
              </>
            )}
          </DialogFooter>
        }
      >
        {success ? (
          <div className="py-8 text-center">
            <CheckCircle2 className="mx-auto size-11 text-[#177143]" />
            <p className="mt-3 font-semibold">Đã ghi nhận thành công</p>
            <p className="mt-1 text-sm text-[#77827B]">Nghiệp vụ đã được gửi đến hệ thống kho.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={<>Kho </>} required>
                <FilterSelect
                  label={loadingOptions ? 'Đang tải kho…' : 'Chọn kho'}
                  value={form.warehouseId}
                  options={warehouses.map((warehouse) => ({
                    value: String(warehouse.id),
                    label: warehouse.name,
                  }))}
                  onChange={(value) => {
                    set('warehouseId', value);
                  }}
                  icon={WarehouseIcon}
                  disabled={busy}
                  className="mt-1.5 w-full min-w-0"
                />
              </FormField>
              <FormField label={<>Sản phẩm </>} required>
                <FilterSelect
                  label={loadingOptions ? 'Đang tải sản phẩm…' : 'Chọn sản phẩm'}
                  value={form.skuId}
                  options={skus.map((sku) => ({
                    value: String(sku.id),
                    label: `${sku.skuCode} — ${sku.name}`,
                  }))}
                  onChange={(value) => set('skuId', value)}
                  icon={Package}
                  disabled={loadingOptions || busy}
                  className="mt-1.5 w-full min-w-0"
                />
              </FormField>
              <FormField label={<>Vị trí nguồn </>} required>
                <FilterSelect
                  label={loadingOptions ? 'Đang tải vị trí…' : 'Chọn ô kệ nguồn'}
                  value={form.fromLocationId}
                  options={binLocations.map((location) => ({
                    value: String(location.id),
                    label: location.fullPath || location.code,
                  }))}
                  onChange={(value) => handleLocationChange('fromLocationId', value)}
                  icon={MapPin}
                  disabled={loadingOptions || busy}
                  className="mt-1.5 w-full min-w-0"
                  emptyLabel="Kho chưa có ô kệ"
                />
              </FormField>
              <FormField label={<>Vị trí đích </>} required>
                <FilterSelect
                  label={loadingOptions ? 'Đang tải vị trí…' : 'Chọn ô kệ đích'}
                  value={form.toLocationId}
                  options={binLocations
                    .filter((location) => String(location.id) !== form.fromLocationId)
                    .map((location) => ({
                      value: String(location.id),
                      label: location.fullPath || location.code,
                    }))}
                  onChange={(value) => handleLocationChange('toLocationId', value)}
                  icon={MapPin}
                  disabled={loadingOptions || busy}
                  className="mt-1.5 w-full min-w-0"
                  emptyLabel="Không còn ô kệ phù hợp"
                />
              </FormField>
              <FormField label={<>Số lượng </>} required>
                <Input
                  className="mt-1.5"
                  disabled={busy}
                  type="number"
                  min="0.0001"
                  step="any"
                  value={form.quantity}
                  onChange={(event) => set('quantity', event.target.value)}
                />
              </FormField>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <MovementLotSelect
                warehouseId={Number(form.warehouseId)}
                skuId={form.skuId}
                locationId={form.fromLocationId}
                value={form.lotId}
                currentLotNo={form.lotNo}
                required={Boolean(skus.find((sku) => String(sku.id) === form.skuId)?.isLotTracked)}
                disabled={busy}
                onValueChange={setLot}
              />
              <FormField label={<>{isPutaway ? 'Mã phiếu cất hàng' : 'Mã phiếu điều chuyển'}</>}>
                <Input
                  className="mt-1.5"
                  disabled={busy}
                  value={form.reference}
                  onChange={(event) => set('reference', event.target.value)}
                />
              </FormField>
            </div>
            <FormField label={<>Ghi chú</>}>
              <Textarea
                className="mt-1.5"
                disabled={busy}
                rows={2}
                value={form.note}
                onChange={(event) => set('note', event.target.value)}
              />
            </FormField>
            {isPutaway && (
              <Button type="button" variant="link" disabled={!canSuggest || busy} onClick={suggest}>
                <Sparkles className="size-4" /> Gợi ý ô kệ phù hợp
              </Button>
            )}
            {suggested && (
              <p className="rounded-lg bg-[#E7F4ED] p-3 text-sm text-[#177143]">{suggested}</p>
            )}
            {error && <WorkflowFeedback error={error} />}
          </div>
        )}
      </FormDialogContent>
    </Dialog>
  );
}
