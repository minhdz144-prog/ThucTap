'use client';
import { useMovementEditorView } from '../hooks/use-movement-editor-view';
import { LocationSelectField } from '@/components/common/location-select-field';
import { LineItemCard } from '@/components/common/line-item-card';
import { LineItemsSection } from '@/components/common/line-items-section';
import { WORKFLOW_KIND } from '@/constants';
import { FormStep } from '@/components/ui/form-steps';
import { baseSkuUnit, fixedSkuUnits } from '@/features/master-data/utils/sku-units';
import { FormDialogContent } from '@/components/ui/form-dialog';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Button } from '@/components/ui/button';
import { TextField, SelectField } from '@/components/ui/fields';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import {
  Dialog,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from '@/components/ui/dialog';
import type {
  MovementDocument,
  MovementLineDraft,
  WorkflowKind,
} from '../types/warehouse-workflow.types';
import { MovementLotSelect } from './movement-lot-select';
import { SkuQuantityFields } from '@/features/master-data/components/sku-quantity-fields';
export function MovementDocumentEditor({
  kind,
  warehouseId,
  document,
  initialLines,
  receiptId,
  onCreated,
  onClose,
  onSaved,
}: {
  kind: WorkflowKind;
  warehouseId: number;
  document?: MovementDocument;
  initialLines?: MovementLineDraft[];
  receiptId?: number;
  onCreated?: (document: MovementDocument) => void | Promise<void>;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { can, f, pending, pendingOptions, selectPending, sourceHints, disabled, steps } =
    useMovementEditorView({
      kind,
      warehouseId,
      document,
      initialLines,
      receiptId,
      onCreated,
      onSaved,
    });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !f.action.busy) onClose();
      }}
    >
      <FormDialogContent
        className="max-w-4xl"
        busy={disabled}
        onCancel={onClose}
        steps={steps}
        header={
          <DialogHeader>
            <DialogTitle>
              {document
                ? 'Sửa phiếu'
                : kind === WORKFLOW_KIND.PUTAWAY
                  ? 'Cất hàng lên kệ'
                  : 'Tạo phiếu điều chuyển'}
            </DialogTitle>
            <DialogDescription>
              Lưu phiếu trước; xác nhận tại chi tiết phiếu để thực hiện chuyển tồn.
            </DialogDescription>
          </DialogHeader>
        }
        footer={
          <DialogFooter>
            <Button type="button" variant="outline" disabled={f.action.busy} onClick={onClose}>
              Hủy
            </Button>

            <PrimaryButton
              type="submit"
              disabled={
                disabled ||
                !can(f.permission) ||
                f.catalogs.skus.loading ||
                f.catalogs.locations.loading ||
                (kind === WORKFLOW_KIND.TRANSFER &&
                  (f.destinationCatalogs.locations.loading ||
                    Boolean(f.destinationCatalogs.locations.error)))
              }
            >
              {f.action.busy ? 'Đang lưu…' : document ? 'Lưu thay đổi' : 'Tạo phiếu'}
            </PrimaryButton>
          </DialogFooter>
        }
        onSubmit={(e) => {
          e.preventDefault();
          void f.submit();
        }}
      >
        <fieldset disabled={disabled} className="space-y-3">
          <FormStep index={0}>
            <p className="text-sm">
              Kho nguồn:{' '}
              <strong>{f.warehouses.find((w) => w.id === String(warehouseId))?.name}</strong>
            </p>
            <TextField
              label="Mã phiếu"
              required
              disabled={Boolean(document)}
              value={f.taskNo}
              maxLength={100}
              onValueChange={f.setTaskNo}
            />
            {kind === WORKFLOW_KIND.TRANSFER && (
              <SelectField
                label="Kho đích"
                value={f.destinationWarehouseId}
                disabled={Boolean(document)}
                onValueChange={f.setDestinationWarehouseId}
                options={f.warehouses
                  .filter((warehouse) => warehouse.id && warehouse.id !== 'all')
                  .map((warehouse) => ({ value: String(warehouse.id), label: warehouse.name }))}
              />
            )}
            <TextField label="Ghi chú" value={f.note} maxLength={2000} onValueChange={f.setNote} />
          </FormStep>
          <FormStep index={1}>
            {kind === WORKFLOW_KIND.PUTAWAY && (
              <>
                <WorkflowFeedback
                  error={pending.error}
                  loading={pending.loading}
                  onRetry={() => void pending.reload()}
                />
                {receiptId && (
                  <p className="text-sm">
                    Hàng đang chờ cất tại ô nhận liên quan phiếu. Chọn nguồn và nhập lượng cần cất;
                    số khả dụng không phải số dư riêng của từng phiếu.
                  </p>
                )}
                {!pending.loading && !pending.error && pending.data?.length === 0 && (
                  <p role="status" className="text-sm">
                    Không còn hàng khả dụng chờ cất tại nguồn nhận phù hợp.
                  </p>
                )}
                <SelectField
                  label="Lấy dòng từ hàng chờ cất"
                  value=""
                  options={pendingOptions}
                  onValueChange={selectPending}
                />
              </>
            )}
            <LineItemsSection count={f.lines.length} onAdd={f.add} disabled={disabled}>
              {f.lines.map((l, index) => (
                <LineItemCard
                  key={l.key}
                  number={index + 1}
                  removeDisabled={f.lines.length === 1}
                  onRemove={() => f.remove(l.key)}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <SelectField
                      label="Mặt hàng"
                      labelClassName="min-w-0"
                      placeholder="Chọn mặt hàng"
                      required
                      value={l.skuId}
                      options={f.catalogs.activeSkus.map((s) => ({
                        value: String(s.id),
                        label: `${s.skuCode} · ${s.name}`,
                      }))}
                      onValueChange={(skuId) =>
                        f.update(l.key, { skuId, lotId: '', lotNo: '', uomId: '' })
                      }
                    />
                    <SkuQuantityFields
                      sku={f.catalogs.activeSkus.find((sku) => String(sku.id) === l.skuId)}
                      uomId={l.uomId}
                      quantity={l.quantity}
                      disabled={disabled}
                      onUnitChange={(uomId) => f.update(l.key, { uomId })}
                      onQuantityChange={(quantity) => f.update(l.key, { quantity })}
                    />
                  </div>
                  <div role="status" className="mt-2 space-y-1 text-xs">
                    <p>{sourceHints[l.key]?.text}</p>
                    {sourceHints[l.key]?.warning && (
                      <p className="text-amber-900">{sourceHints[l.key].warning}</p>
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E1E6E3] pt-3 sm:grid-cols-2">
                    <LocationSelectField
                      label="Vị trí nguồn"
                      labelClassName="min-w-0"
                      placeholder="Chọn vị trí nguồn"
                      required
                      value={l.fromLocationId}
                      options={f.from.map((p) => ({
                        value: String(p.id),
                        label: p.fullPath || p.code,
                      }))}
                      onValueChange={(fromLocationId) =>
                        f.update(l.key, {
                          fromLocationId,
                          toLocationId: '',
                          lotId: '',
                          lotNo: '',
                        })
                      }
                    />
                    <LocationSelectField
                      label="Vị trí đích"
                      labelClassName="min-w-0"
                      placeholder="Chọn vị trí đích"
                      required
                      value={l.toLocationId}
                      options={f.to
                        .filter((p) => String(p.id) !== l.fromLocationId)
                        .map((p) => ({ value: String(p.id), label: p.fullPath || p.code }))}
                      onValueChange={(toLocationId) => f.update(l.key, { toLocationId })}
                    />
                    <MovementLotSelect
                      warehouseId={warehouseId}
                      skuId={l.skuId}
                      locationId={l.fromLocationId}
                      value={l.lotId}
                      currentLotNo={l.lotNo}
                      required={Boolean(
                        f.catalogs.activeSkus.find((s) => String(s.id) === l.skuId)?.isLotTracked
                      )}
                      disabled={disabled}
                      onValueChange={(lotId, lotNo) => f.update(l.key, { lotId, lotNo })}
                    />
                    {kind === WORKFLOW_KIND.PUTAWAY && (
                      <div className="flex items-end justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => void f.suggest(l.key)}
                        >
                          Gợi ý vị trí
                        </Button>
                      </div>
                    )}
                  </div>
                </LineItemCard>
              ))}
            </LineItemsSection>
          </FormStep>
          <FormStep index={2}>
            <p className="text-sm">
              <strong>{f.taskNo}</strong> · {f.lines.length} dòng hàng
            </p>
            <ul className="space-y-2 text-sm">
              {f.lines.map((line) => (
                <li key={line.key} className="rounded border p-2">
                  {f.catalogs.activeSkus.find((sku) => String(sku.id) === line.skuId)?.name} ·{' '}
                  {line.quantity}{' '}
                  {
                    (line.uomId
                      ? fixedSkuUnits(
                          f.catalogs.activeSkus.find((sku) => String(sku.id) === line.skuId)
                        ).find((u) => String(u.uomId) === line.uomId)
                      : baseSkuUnit(
                          f.catalogs.activeSkus.find((sku) => String(sku.id) === line.skuId)
                        )
                    )?.code
                  }
                  <span className="block break-words text-xs text-muted-foreground">
                    {f.from.find((p) => String(p.id) === line.fromLocationId)?.fullPath} →{' '}
                    {f.to.find((p) => String(p.id) === line.toLocationId)?.fullPath} · Lô:{' '}
                    {line.lotNo || 'Không theo lô'}
                  </span>
                </li>
              ))}
            </ul>
            {f.note && <p className="whitespace-pre-wrap text-sm">Ghi chú: {f.note}</p>}
            <p className="text-xs text-muted-foreground">
              Lưu phiếu trước. Xác nhận trong chi tiết phiếu để chuyển hàng.
            </p>
          </FormStep>
        </fieldset>
        <WorkflowFeedback
          error={
            f.action.error ||
            f.catalogs.skus.error ||
            f.catalogs.locations.error ||
            (kind === WORKFLOW_KIND.TRANSFER ? f.destinationCatalogs.locations.error : null)
          }
          info={f.suggestion}
          loading={
            f.catalogs.skus.loading ||
            f.catalogs.locations.loading ||
            (kind === WORKFLOW_KIND.TRANSFER && f.destinationCatalogs.locations.loading)
          }
          onRetry={() => {
            void f.catalogs.locations.reload();
            void f.destinationCatalogs.locations.reload();
          }}
        />
        {f.uncertain && (
          <p role="alert">
            Chưa xác định kết quả. Đóng form và tải lại danh sách theo mã phiếu trước khi tạo tiếp.
          </p>
        )}
      </FormDialogContent>
    </Dialog>
  );
}
