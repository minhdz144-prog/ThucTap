import type { Sku } from '@/features/master-data/types/master-data.types';
import { baseSkuUnit, fixedSkuUnits } from '@/features/master-data/utils/sku-units';
import {
  availableInUnit,
  quantityInBase,
  stockQuantityLabel,
} from '@/features/master-data/utils/unit-quantities';
import { scaledQuantity, quantityString } from '@/features/warehouse-workflows/utils/quantity';
import type { OutboundDraftLine } from '../types/outbound-draft.types';
import type {
  AvailabilityQuery,
  AvailabilityHint,
  OutboundAvailability,
} from '../types/availability.types';

export const availabilityKey = (line: OutboundDraftLine) =>
  `${line.skuId}:${line.minimumShelfLifeDays?.trim() || '2'}`;
export function availabilityQueries(
  warehouseId: number,
  lines: OutboundDraftLine[],
  deliveryDate: string
) {
  const queries = new Map<string, AvailabilityQuery>();
  const date = deliveryDate ? new Date(deliveryDate) : null;
  if (date && !Number.isFinite(date.getTime())) return [];
  for (const line of lines) {
    const days = Number(line.minimumShelfLifeDays?.trim() || '2');
    if (!/^[1-9]\d*$/.test(line.skuId) || !Number.isInteger(days) || days < 0 || days > 365)
      continue;
    queries.set(availabilityKey(line), {
      warehouseId: String(warehouseId),
      skuId: line.skuId,
      minimumShelfLifeDays: days,
      ...(date ? { deliveryDate: date.toISOString() } : {}),
    });
  }
  return [...queries].map(([key, query]) => ({ key, query }));
}

export function availabilityHints(
  lines: OutboundDraftLine[],
  skus: Sku[],
  data: Record<string, { data?: OutboundAvailability; error?: string }>,
  allowed: boolean,
  loading: boolean
): Record<number, AvailabilityHint> {
  return Object.fromEntries(
    lines.map((line) => {
      const sku = skus.find((s) => String(s.id) === line.skuId);
      const key = availabilityKey(line),
        result = data[key];
      let hint: AvailabilityHint = { text: 'Chọn mặt hàng để xem tồn.' };
      if (sku) {
        if (!allowed)
          hint = { text: 'Cần quyền xem đơn xuất, SKU và tồn kho để xem lượng tham khảo.' };
        else if (result?.error) hint = { text: `Chưa đọc được tồn: ${result.error}` };
        else if (result?.data?.deliveryDateRequired)
          hint = { text: 'Nhập ngày giao dự kiến để xem các lô đủ hạn sử dụng.' };
        else if (result?.data?.availableBase != null) {
          try {
            const unit = line.uomId
              ? fixedSkuUnits(sku).find((u) => u.uomId === line.uomId)
              : baseSkuUnit(sku);
            if (!unit?.factorToBase) throw new Error('Chọn đơn vị để quy đổi tồn.');
            const available = result.data.availableBase;
            const demand = lines
              .filter((other) => availabilityKey(other) === key)
              .reduce((sum, other) => {
                const otherUnit = other.uomId
                  ? fixedSkuUnits(sku).find((u) => u.uomId === other.uomId)
                  : baseSkuUnit(sku);
                if (!other.quantity.trim() || !otherUnit?.factorToBase) return sum;
                return sum + scaledQuantity(quantityInBase(other.quantity, otherUnit.factorToBase));
              }, BigInt(0));
            hint = {
              text: `Có thể phân bổ hiện tại: ${stockQuantityLabel(availableInUnit(available, unit.factorToBase), unit.code)}. Phân bổ sẽ kiểm tra lại tồn và khóa vị trí.`,
              warning:
                demand > scaledQuantity(available)
                  ? `Tổng nhu cầu các dòng cùng SKU/điều kiện hạn: ${stockQuantityLabel(quantityString(demand), result.data.baseUom ?? 'đơn vị cơ sở')} vượt tồn tham khảo. Vẫn có thể lưu đơn và xử lý thiếu hàng.`
                  : undefined,
            };
          } catch {
            hint = { text: 'Chọn đơn vị và nhập số lượng hợp lệ để so sánh tồn.' };
          }
        } else
          hint = {
            text: loading
              ? 'Đang đọc tồn có thể phân bổ…'
              : 'Kiểm tra SKU và số ngày còn hạn để đọc tồn.',
          };
      }
      return [line.key, hint];
    })
  );
}
