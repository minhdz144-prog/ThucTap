'use client';

import { PERMISSION, ROUTES } from '@/constants';
import { TextField, SelectField } from '@/components/ui/fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Card } from '@/components/ui/card';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { useLookupTools } from '../hooks/use-lookup-tools';
import type { Sku, Uom } from '../types/master-data.types';
import Link from 'next/link';

export function LookupTools({
  skus,
  uoms,
  loading,
}: {
  skus: Sku[];
  uoms: Uom[];
  loading: boolean;
}) {
  const f = useLookupTools({ skus, uoms });
  const fieldsLoading = loading || f.targets.loading;
  return (
    <Card as="details" shadow="subtle" className="mb-3 overflow-hidden">
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-[#26332B] focus-visible:outline-2 focus-visible:outline-primary">
        Tra cứu mã vạch & quy đổi đơn vị{' '}
        <span className="ml-1 text-xs font-normal text-muted-foreground">· Mở công cụ</span>
      </summary>
      <div className="divide-y divide-[#E7EBE8] border-t">
        {f.can(PERMISSION.SKU.READ) && (
          <div className="space-y-3 p-4 sm:p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#26332B]">Tra cứu Sản phẩm & mã vạch</h2>
              <Link
                href={ROUTES.LOCATIONS}
                className="text-xs font-medium text-[#647068] underline underline-offset-2 hover:text-[#21744F]"
              >
                Tra cứu vị trí kho
              </Link>
            </div>
            <form
              className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                f.scan();
              }}
            >
              <TextField
                label="Mã SKU / mã vạch / tên nông sản"
                labelClassName="min-w-0"
                placeholder="Nhập mã hoặc tên nông sản…"
                value={f.code}
                onValueChange={f.setCode}
              />
              <PrimaryButton type="submit" className="h-10 py-2" disabled={loading}>
                Tra cứu
              </PrimaryButton>
            </form>
            {f.lookup && (
              <div
                role="status"
                className="max-h-40 space-y-1 overflow-y-auto rounded-md bg-[#F7F9F8] px-3 py-2 text-sm text-[#425047]"
              >
                {f.lookup.length === 0
                  ? 'Không tìm thấy SKU hoặc mã vạch phù hợp.'
                  : f.lookup.map((sku) => (
                      <p key={sku.id}>
                        <span className="font-medium">{sku.skuCode}</span> · {sku.name}
                      </p>
                    ))}
              </div>
            )}
          </div>
        )}
        {f.canConvert && (
          <div className="space-y-3 p-4 sm:p-3">
            <h2 className="text-sm font-semibold text-[#26332B]">Quy đổi đơn vị</h2>
            <form
              className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                void f.convert();
              }}
            >
              <SelectField
                label="SKU cần quy đổi"
                value={f.skuId}
                disabled={fieldsLoading}
                options={f.conversionSkus.map((sku) => ({
                  value: String(sku.id),
                  label: `${sku.skuCode} · ${sku.name}`,
                }))}
                onValueChange={f.setSkuId}
              />
              <TextField
                label="Số lượng"
                value={f.quantity}
                type="number"
                min="0.0001"
                step="0.0001"
                placeholder="0"
                onValueChange={f.setQuantity}
              />
              <SelectField
                label="Từ đơn vị"
                value={f.fromUomId}
                disabled={fieldsLoading || !f.skuId}
                options={f.units.map((unit) => ({
                  value: String(unit.uomId),
                  label: unit.uomCode,
                }))}
                onValueChange={f.setFromUomId}
              />
              <SelectField
                label="Sang đơn vị"
                value={f.toUomId}
                disabled={fieldsLoading || !f.skuId}
                options={[
                  { value: '', label: 'Đơn vị cơ sở' },
                  ...f.units.map((unit) => ({ value: String(unit.uomId), label: unit.uomCode })),
                ]}
                onValueChange={f.setToUomId}
              />
              <PrimaryButton
                type="submit"
                className="h-10 py-2 sm:col-span-2 sm:justify-self-end xl:col-span-1"
                disabled={f.busy || fieldsLoading || !f.skuId || !f.fromUomId || !f.quantity}
              >
                {f.busy ? 'Đang quy đổi…' : 'Quy đổi'}
              </PrimaryButton>
            </form>
            {f.canConvert && !f.can(PERMISSION.BARCODE.CREATE) && (
              <p className="text-xs text-[#77827B]">Chọn đơn vị đã cấu hình cho SKU để quy đổi.</p>
            )}
            {f.conversion && (
              <p role="status" className="rounded-md bg-[#E7F4ED] px-3 py-2 text-sm text-[#21744F]">
                Kết quả:{' '}
                <strong>
                  {f.conversion.convertedQuantity} {f.conversion.toUomCode}
                </strong>{' '}
                · Hệ số {f.conversion.factor}
              </p>
            )}
          </div>
        )}
        {f.can(PERMISSION.SKU.READ) && !f.can(PERMISSION.UOM.READ) && (
          <p className="px-4 py-3 text-sm text-[#647068]">Bạn chưa có quyền quy đổi đơn vị tính.</p>
        )}
        {(f.error || f.targets.error || f.targets.loading) && (
          <div className="px-4 sm:px-5">
            <WorkflowFeedback
              error={f.error || f.targets.error}
              loading={f.targets.loading}
              onRetry={() => void f.targets.reload()}
            />
          </div>
        )}
      </div>
    </Card>
  );
}
