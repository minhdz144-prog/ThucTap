import { stepValidation } from '@/lib/form-steps';
import { movementDocumentSchema } from '../utils/movement-document';
import { baseSkuUnit, fixedSkuUnits } from '@/features/master-data/utils/sku-units';
import type { Sku } from '@/features/master-data/types/master-data.types';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import type { MovementLineDraft } from '../types/warehouse-workflow.types';
export function movementEditorSteps(
  warehouseId: number,
  f: {
    destinationWarehouseId: string;
    taskNo: string;
    note: string;
    lines: MovementLineDraft[];
    catalogs: { activeSkus: Sku[] };
    from: WarehouseLocation[];
    to: WarehouseLocation[];
  }
) {
  const validation = movementDocumentSchema.safeParse({
    warehouseId,
    destinationWarehouseId: Number(f.destinationWarehouseId),
    taskNo: f.taskNo,
    note: f.note,
    items: f.lines.map((line) => ({
      ...line,
      lotId: line.lotId || undefined,
      lotNo: line.lotNo || undefined,
      uomId: line.uomId || undefined,
    })),
  });
  const invalidLine = f.lines.some((line) => {
    const sku = f.catalogs.activeSkus.find((sku) => String(sku.id) === line.skuId);
    return (
      !sku ||
      (sku.isLotTracked && (!line.lotId || !line.lotNo)) ||
      !(line.uomId
        ? fixedSkuUnits(sku).some((u) => String(u.uomId) === line.uomId)
        : baseSkuUnit(sku)) ||
      !f.from.some((p) => String(p.id) === line.fromLocationId) ||
      !f.to.some((p) => String(p.id) === line.toLocationId)
    );
  });
  return [
    {
      title: 'Thông tin kho',
      ...stepValidation(validation, ['warehouseId', 'destinationWarehouseId', 'taskNo', 'note']),
    },
    {
      title: 'Hàng & vị trí',
      ...stepValidation(
        validation,
        ['items'],
        invalidLine ? 'Chọn mặt hàng, lô và vị trí nguồn / đích hợp lệ.' : undefined
      ),
    },
    { title: 'Kiểm tra & lưu', valid: true },
  ];
}
