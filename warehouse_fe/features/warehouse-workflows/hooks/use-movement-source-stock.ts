'use client';
import { useCallback } from 'react';
import { PERMISSION } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import type { InventoryBalance } from '@/features/inventory/types/inventory.types';
import { inventoryService } from '@/features/inventory/services/inventory.service';
import { getWmsErrorMessage } from '@/lib/api-error';
import { baseSkuUnit, fixedSkuUnits } from '@/features/master-data/utils/sku-units';
import {
  availableInUnit,
  quantityInBase,
  stockQuantityLabel,
} from '@/features/master-data/utils/unit-quantities';
import type { Sku } from '@/features/master-data/types/master-data.types';
import type { MovementLineDraft } from '../types/warehouse-workflow.types';
import { quantityString, scaledQuantity } from '../utils/quantity';

export function useMovementSourceStock(
  warehouseId: number,
  lines: MovementLineDraft[],
  skus: Sku[]
) {
  const { can, user, workingWarehouse } = useWmsSession();
  const queries = [
    ...new Set(
      lines
        .filter((line) => /^[1-9]\d*$/.test(line.skuId) && /^[1-9]\d*$/.test(line.fromLocationId))
        .map((line) => `${line.skuId}:${line.fromLocationId}`)
    ),
  ];
  const key = JSON.stringify(queries);
  const fetch = useCallback(async (): Promise<
    Record<string, { rows?: InventoryBalance[]; error?: string }>
  > => {
    const keys: string[] = JSON.parse(key);
    return Object.fromEntries(
      await Promise.all(
        keys.map(async (key) => {
          const [skuId, locationId] = key.split(':');
          try {
            return [
              key,
              {
                rows: await inventoryService.atSource(
                  warehouseId,
                  Number(skuId),
                  Number(locationId)
                ),
              },
            ] as const;
          } catch (error) {
            return [key, { error: getWmsErrorMessage(error) }] as const;
          }
        })
      )
    );
  }, [key, warehouseId]);
  const allowed = can(PERMISSION.INVENTORY.READ);
  const resource = useScopedResource(
    `${user.id}:${workingWarehouse.key}:${warehouseId}:${key}`,
    allowed && queries.length > 0,
    fetch
  );
  const hints = Object.fromEntries(
    lines.map((line) => {
      let text = 'Chọn SKU và vị trí nguồn để xem tồn.',
        warning: string | undefined;
      const result = resource.data?.[`${line.skuId}:${line.fromLocationId}`];
      const sku = skus.find((s) => String(s.id) === line.skuId);
      if (!allowed) text = 'Cần quyền xem tồn kho để đọc tồn nguồn.';
      else if (sku?.isLotTracked && !line.lotId)
        text = 'Chọn lô tại nguồn để xem lượng khả dụng của dòng.';
      else if (result?.error) text = `Chưa đọc được tồn nguồn: ${result.error}`;
      else if (result?.rows) {
        try {
          const available = result.rows
            .filter(
              (row) =>
                !row.isBlocked &&
                (line.lotId ? String(row.lotId) === line.lotId : row.lotId == null)
            )
            .reduce((sum, row) => sum + scaledQuantity(String(row.qtyAvailable)), BigInt(0));
          const unit = line.uomId
            ? fixedSkuUnits(sku).find((u) => String(u.uomId) === line.uomId)
            : baseSkuUnit(sku);
          if (!unit?.factorToBase) throw new Error('Chọn đơn vị.');
          text = `Khả dụng tại nguồn: ${stockQuantityLabel(availableInUnit(quantityString(available), unit.factorToBase), unit.code)}. Xác nhận sẽ kiểm tra lại tồn và khóa vị trí.`;
          if (
            line.quantity.trim() &&
            scaledQuantity(quantityInBase(line.quantity, unit.factorToBase)) > available
          )
            warning = 'Lượng chuyển vượt tồn tham khảo tại nguồn.';
        } catch {
          text = 'Chọn đơn vị và số lượng hợp lệ để so sánh tồn nguồn.';
        }
      } else if (resource.loading) text = 'Đang đọc tồn nguồn…';
      return [line.key, { text, warning }];
    })
  );
  return hints;
}
