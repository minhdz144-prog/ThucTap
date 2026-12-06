'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { Card } from '@/components/ui/card';
import { PERMISSION, RECORD_STATUS, STATUS_LABEL, SKU_STATUS } from '@/constants';
import { ImagePlus } from 'lucide-react';
import Image from 'next/image';
import { useRef } from 'react';
import { FormStep } from '@/components/ui/form-steps';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  CheckboxField,
  PositiveIntegerField,
  SelectField,
  TextField,
} from '@/components/ui/fields';
import { Input } from '@/components/ui/input';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useSkuDialogForm } from '@/features/master-data/hooks/use-master-data-forms';
import type { SkuForm } from '@/features/master-data/schemas/master-data';
import {
  isSkuImageUploadConfigured,
  SKU_IMAGE_ACCEPT,
} from '@/features/master-data/schemas/sku-image';
import type { Category, Sku, Uom } from '@/features/master-data/types/master-data.types';
import { SkuUnitEditor } from './sku-unit-editor';

export function SkuDialog({
  open,
  sku,
  categories,
  uoms,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  sku?: Sku;
  categories: Category[];
  uoms: Uom[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const {
    can,
    form,
    update,
    message,
    submitting,
    submit,
    uploading,
    imageError,
    uploadImage,
    fieldError,
    unitKeys,
    addUnit,
    removeUnit,
    updateUnit,
    unitError,
    isDirty,
    steps,
  } = useSkuDialogForm({
    open,
    sku,
    onOpenChange,
    onSaved,
  });
  const busy = submitting || uploading;
  const canEdit = can(sku ? PERMISSION.SKU.UPDATE : PERMISSION.SKU.CREATE);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageChanged = form.imageUrl !== (sku?.imageUrl ?? '');
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!busy) onOpenChange(nextOpen);
      }}
    >
      <FormDialogContent
        className="max-w-3xl"
        busy={busy}
        onCancel={() => onOpenChange(false)}
        steps={steps}
        header={
          <DialogHeader>
            <DialogTitle>{sku ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm'}</DialogTitle>
            <DialogDescription>
              Điền thông tin sản phẩm, đơn vị tính và kiểm tra trước khi lưu.
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            {isDirty && (
              <p role="status" className="mr-auto text-sm text-muted-foreground">
                Có thay đổi chưa lưu
              </p>
            )}
            <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <PrimaryButton
              disabled={
                busy ||
                !form.skuCode.trim() ||
                !form.name.trim() ||
                (!sku && !form.uomId) ||
                !canEdit
              }
              onClick={() => void submit()}
            >
              {uploading
                ? 'Đang tải ảnh…'
                : submitting
                  ? 'Đang lưu…'
                  : sku
                    ? 'Lưu thay đổi'
                    : 'Tạo sản phẩm'}
            </PrimaryButton>
          </DialogFooter>
        }
      >
        <fieldset disabled={busy || !canEdit} className="space-y-3">
          <FormStep index={0}>
            <Card
              aria-label="Ảnh sản phẩm"
              as="section"
              className="flex flex-wrap items-center gap-4 p-3"
            >
              {form.imageUrl ? (
                <Image
                  src={form.imageUrl}
                  alt={`Ảnh ${form.name || 'sản phẩm'}`}
                  width={88}
                  height={88}
                  className="h-22 w-22 rounded-lg border border-[#E1E6E3] object-contain"
                />
              ) : (
                <div className="flex h-22 w-22 items-center justify-center rounded-lg bg-[#F7F9F8]">
                  <ImagePlus aria-hidden="true" className="h-7 w-7 text-[#77827B]" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <label htmlFor="sku-image" className="block text-sm font-semibold text-[#26332B]">
                  Ảnh sản phẩm
                </label>
                <Input
                  ref={imageInput}
                  id="sku-image"
                  type="file"
                  accept={SKU_IMAGE_ACCEPT}
                  disabled={busy || !canEdit || !isSkuImageUploadConfigured}
                  aria-describedby="sku-image-help sku-image-status"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (file) void uploadImage(file);
                  }}
                />
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => imageInput.current?.click()}
                  disabled={busy || !canEdit || !isSkuImageUploadConfigured}
                >
                  {form.imageUrl ? 'Thay ảnh' : 'Chọn ảnh'}
                </Button>
                <p id="sku-image-help" className="text-xs text-[#77827B]">
                  JPG, PNG hoặc WebP · Tối đa 5 MB
                </p>
                <p id="sku-image-status" role="status" className="text-xs text-[#425047]">
                  {uploading
                    ? 'Đang tải ảnh…'
                    : !isSkuImageUploadConfigured
                      ? 'Chưa cấu hình dịch vụ tải ảnh.'
                      : form.imageUrl
                        ? imageChanged
                          ? 'Ảnh đã tải lên. Lưu thông tin SKU để áp dụng.'
                          : 'Ảnh hiện tại của SKU.'
                        : 'Chưa có ảnh sản phẩm.'}
                </p>
                {form.imageUrl && (
                  <Button
                    variant="dangerLink"
                    type="button"
                    disabled={busy || !canEdit}
                    onClick={() => update('imageUrl', '')}
                  >
                    Gỡ ảnh khỏi SKU
                  </Button>
                )}
                {imageError && (
                  <p role="alert" className="text-sm text-[#A33A2B]">
                    {imageError}
                  </p>
                )}
              </div>
            </Card>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Mã mặt hàng"
                validationError={fieldError('skuCode')}
                required={!sku}
                value={form.skuCode}
                disabled={Boolean(sku)}
                onValueChange={(value) => update('skuCode', value)}
              />
              <TextField
                label="Tên nông sản"
                validationError={fieldError('name')}
                required
                value={form.name}
                onValueChange={(value) => update('name', value)}
              />
              <SelectField
                label="Danh mục"
                validationError={fieldError('categoryId')}
                value={form.categoryId}
                onValueChange={(value) => update('categoryId', value)}
                options={[
                  { value: '', label: 'Chưa phân loại' },
                  ...categories.map((item) => ({ value: item.id.toString(), label: item.name })),
                ]}
              />
              <SelectField
                label="Đơn vị tính cơ sở"
                validationError={fieldError('uomId')}
                required={!sku}
                value={form.uomId}
                placeholder="Chọn đơn vị tính"
                disabled={Boolean(sku)}
                onValueChange={(value) => update('uomId', value)}
                options={uoms
                  .filter((item) => item.isActive || String(item.id) === form.uomId)
                  .map((item) => ({
                    value: item.id.toString(),
                    label: `${item.name} (${item.code})`,
                  }))}
              />
              <SelectField
                label="Trạng thái"
                required
                value={form.status}
                onValueChange={(value) => update('status', value as SkuForm['status'])}
                options={[
                  { value: RECORD_STATUS.ACTIVE, label: STATUS_LABEL.ACTIVE },
                  { value: SKU_STATUS.DRAFT, label: STATUS_LABEL.DRAFT },
                  { value: RECORD_STATUS.INACTIVE, label: STATUS_LABEL.INACTIVE },
                ]}
              />
              <PositiveIntegerField
                label="Hạn bảo quản mặc định (ngày)"
                validationError={fieldError('shelfLife')}
                value={form.shelfLife}
                errorMessage="Hạn bảo quản phải là số nguyên lớn hơn 0."
                onValueChange={(value) => update('shelfLife', value)}
              />
            </div>
          </FormStep>
          <FormStep index={1}>
            <section
              className="rounded-lg border bg-gray-50 p-3"
              aria-label="Thông số kiểm tra sức chứa"
            >
              <h3 className="text-sm font-semibold">Thông số kiểm tra sức chứa</h3>
              <p className="my-2 text-xs text-muted-foreground">
                Tính trên một đơn vị cơ sở. Đơn vị KG mặc định nặng 1 kg; cần khai báo thể tích khi
                ô có giới hạn m³. Để trống là chưa khai báo.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Khối lượng / đơn vị cơ sở (kg)"
                  validationError={fieldError('weightPerBaseUnit')}
                  type="number"
                  min="0.000001"
                  step="0.000001"
                  value={form.weightPerBaseUnit}
                  disabled={busy || !canEdit}
                  onValueChange={(value) => update('weightPerBaseUnit', value)}
                />
                <TextField
                  label="Thể tích / đơn vị cơ sở (m³)"
                  validationError={fieldError('volumePerBaseUnit')}
                  type="number"
                  min="0.000001"
                  step="0.000001"
                  value={form.volumePerBaseUnit}
                  disabled={busy || !canEdit}
                  onValueChange={(value) => update('volumePerBaseUnit', value)}
                />
              </div>
            </section>
            <div className="mt-2 flex flex-wrap gap-4 text-sm text-[#425047]">
              <CheckboxField
                label="Quản lý theo lô"
                checked={form.isLotTracked}
                onCheckedChange={(value) => update('isLotTracked', value)}
              />
              <CheckboxField
                label="Theo dõi hạn sử dụng"
                checked={form.isExpiryTracked}
                onCheckedChange={(value) => update('isExpiryTracked', value)}
              />
            </div>
            <SkuUnitEditor
              units={form.units}
              baseUomId={form.uomId}
              uoms={uoms}
              persistedUnitIds={sku?.units?.map((unit) => unit.uomId)}
              disabled={busy || !canEdit}
              onChange={(units) => update('units', units)}
              fieldKeys={unitKeys}
              onAdd={addUnit}
              onRemove={removeUnit}
              onUpdate={updateUnit}
              fieldError={(index, key) => fieldError(`units.${index}.${key}`)}
              error={unitError}
            />
          </FormStep>
          <FormStep index={2}>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Mã mặt hàng</dt>
                <dd>{form.skuCode}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tên sản phẩm</dt>
                <dd>{form.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Đơn vị cơ sở</dt>
                <dd>{uoms.find((u) => String(u.id) === form.uomId)?.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Bảo quản</dt>
                <dd>{form.shelfLife ? `${form.shelfLife} ngày` : 'Chưa khai báo'}</dd>
              </div>
            </dl>
            <p className="text-sm">
              {form.isLotTracked ? 'Có theo dõi lô' : 'Không theo dõi lô'} ·{' '}
              {form.isExpiryTracked ? 'Có theo dõi hạn sử dụng' : 'Không theo dõi hạn sử dụng'}
            </p>
            <p className="text-sm">{form.units.length} đơn vị quy đổi được cấu hình.</p>
            <p className="text-xs text-muted-foreground">
              Chọn bước phía trên để kiểm tra lại thông số trước khi lưu.
            </p>
          </FormStep>
        </fieldset>
        {message && <WorkflowFeedback error={message} />}
      </FormDialogContent>
    </Dialog>
  );
}
