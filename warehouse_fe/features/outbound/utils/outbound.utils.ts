import {
  LOCALE,
  ALLOCATION_STATUS,
  PACKAGE_STATUS,
  LOCATION_TYPE,
  LOCATION_PURPOSE,
  ORDER_STATUS,
} from '@/constants';

import { legacyIdentifierNumber } from '@/lib/numeric-contract';
import {
  scaledQuantity,
  quantityString,
  quantityNumber,
} from '@/features/warehouse-workflows/utils/quantity';
import type {
  OutboundOrder,
  OutboundAllocation,
  PickTask,
  ConfirmPickPayload,
  PackPayload,
} from '../types/outbound.types';
import type { WarehouseLocation } from '@/features/locations/types/warehouse-location.types';
import { quantitySchema, priceSchema } from '../schemas/outbound.schema';

export const formatQuantity = (n: number | string) =>
  Number(n).toLocaleString(LOCALE.VI, { maximumFractionDigits: 4 });
export const pickingDocumentCode = (task: PickTask) =>
  [...new Set(task.putawayTaskNos?.filter((code) => code.trim()) ?? [])].join(', ') ||
  'Chưa có phiếu cất hàng';
export const liveAllocations = (o: OutboundOrder) =>
  o.items.flatMap((line) =>
    line.allocations
      .filter((a) => a.status !== ALLOCATION_STATUS.RELEASED)
      .map((a) => ({ ...a, line }))
  );
export const pickRemaining = (a: OutboundAllocation) =>
  Math.max(0, Number(a.quantity) - Number(a.pickedQuantity));
export function packageRemaining(o: OutboundOrder, a: OutboundAllocation) {
  const draft = o.packages
    .filter((p) => p.status === PACKAGE_STATUS.DRAFT)
    .flatMap((p) => p.items)
    .filter((i) => i.allocationId === a.id)
    .reduce((sum, i) => sum + Number(i.quantity), 0);
  return Math.max(0, Number(a.pickedQuantity) - Number(a.packedQuantity) - draft);
}
export function reservePayload(o: OutboundOrder) {
  const amounts = new Map<number, bigint>();
  for (const a of liveAllocations(o)) {
    const inventoryId = legacyIdentifierNumber(a.inventoryId);
    amounts.set(
      inventoryId,
      (amounts.get(inventoryId) ?? BigInt(0)) + scaledQuantity(String(a.quantity))
    );
  }
  if (!amounts.size) throw new Error('Chưa có phân bổ để giữ hàng.');
  return {
    warehouseId: o.warehouseId,
    orderNo: o.orderNo,
    allocations: [...amounts].map(([inventoryId, quantity]) => ({
      inventoryId,
      quantity: quantityNumber(quantityString(quantity)),
    })),
  };
}
export function stagingId(o: OutboundOrder) {
  return liveAllocations(o).find((a) => a.stagingInventory)?.stagingInventory?.locationId;
}
export function pickPayload(
  o: OutboundOrder,
  location: WarehouseLocation | undefined,
  values: Record<string, string>,
  requestKey: string
): ConfirmPickPayload {
  if (
    !location ||
    location.warehouseId !== o.warehouseId ||
    !location.isActive ||
    location.locationType !== LOCATION_TYPE.BIN ||
    location.purpose !== LOCATION_PURPOSE.STAGING
  )
    throw new Error('Chọn ô tập kết STAGING đang hoạt động trong kho.');
  const existing = stagingId(o);
  if (existing && existing !== location.id)
    throw new Error('Tiếp tục soạn về ô tập kết đã dùng cho đơn.');
  const picks = liveAllocations(o)
    .filter((a) => values[a.id]?.trim())
    .map((a) => {
      const pickedQuantity = quantitySchema.parse(values[a.id]);
      if (
        scaledQuantity(String(pickedQuantity)) >
        scaledQuantity(String(a.quantity)) - scaledQuantity(String(a.pickedQuantity))
      )
        throw new Error('Số lượng soạn vượt phần còn lại.');
      return { allocationId: a.id, inventoryId: a.inventoryId, pickedQuantity };
    });
  if (!picks.length) throw new Error('Nhập số lượng soạn cho ít nhất một phân bổ.');
  return {
    warehouseId: o.warehouseId,
    orderNo: o.orderNo,
    stagingLocationId: location.id,
    requestKey,
    picks,
  };
}
export function packPayload(
  o: OutboundOrder,
  values: Record<string, string>,
  packageNo: string,
  weight: string,
  label: string
): PackPayload {
  const items = liveAllocations(o)
    .filter((a) => values[a.id]?.trim())
    .map((a) => {
      const quantity = quantitySchema.parse(values[a.id]);
      if (
        scaledQuantity(String(quantity)) >
        scaledQuantity(String(a.pickedQuantity)) -
          scaledQuantity(String(a.packedQuantity)) -
          o.packages
            .filter((p) => p.status === PACKAGE_STATUS.DRAFT)
            .flatMap((p) => p.items)
            .filter((i) => i.allocationId === a.id)
            .reduce((total, item) => total + scaledQuantity(String(item.quantity)), BigInt(0))
      )
        throw new Error('Số lượng đóng gói vượt phần đã soạn còn lại.');
      return { allocationId: a.id, quantity };
    });
  if (!items.length) throw new Error('Nhập số lượng cho ít nhất một phân bổ.');
  if (!packageNo.trim() || packageNo.length > 100 || label.length > 500)
    throw new Error('Mã kiện hoặc nhãn không hợp lệ.');
  return {
    warehouseId: o.warehouseId,
    orderNo: o.orderNo,
    packageNo: packageNo.trim(),
    weight: weight.trim() ? quantitySchema.parse(weight) : undefined,
    label: label.trim() || undefined,
    items,
  };
}
export function shipPayload(o: OutboundOrder, carrierName: string, trackingNumber: string) {
  const location = stagingId(o);
  if (o.status !== ORDER_STATUS.PACKED || !location)
    throw new Error('Đơn phải đóng gói xong trước khi xuất.');
  if (!carrierName.trim() || carrierName.length > 200 || trackingNumber.length > 100)
    throw new Error('Nhập nhà vận chuyển hợp lệ.');
  const groups = new Map<string, { skuId: number; lotId?: number; quantity: bigint }>();
  for (const a of liveAllocations(o)) {
    const key = `${a.line.skuId}:${a.inventory.lotId ?? ''}`;
    const row = groups.get(key) ?? {
      skuId: a.line.skuId,
      lotId: a.inventory.lotId ?? undefined,
      quantity: BigInt(0),
    };
    row.quantity += scaledQuantity(String(a.packedQuantity));
    groups.set(key, row);
  }
  const items = [...groups.values()]
    .filter((i) => i.quantity > BigInt(0))
    .map((i) => ({ ...i, quantity: quantityNumber(quantityString(i.quantity)) }));
  if (!items.length) throw new Error('Đơn không có hàng để xuất.');
  return {
    warehouseId: o.warehouseId,
    orderNo: o.orderNo,
    stagingLocationId: location,
    carrierName: carrierName.trim(),
    trackingNumber: trackingNumber.trim() || undefined,
    items,
  };
}
export { priceSchema };

export { ORDER_STATUS_LABELS as orderStatusLabels } from '@/constants';
