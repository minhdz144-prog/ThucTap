import {
  type PickTaskStatus,
  type PackageStatus,
  type OrderStatus,
  type ShortageAction,
} from '@/constants';

export type Quantity = number | string;
export type { OrderStatus } from '@/constants';
export type { ShortageAction } from '@/constants';
export interface OutboundItemInput {
  skuId: number;
  quantity: Quantity;
  minimumShelfLifeDays?: number;
  uomId?: number;
  unitPrice?: Quantity;
}
export interface CreateOutboundOrderPayload {
  pickingDueAt?: string;
  warehouseId: number;
  orderNo?: string;
  customerName: string;
  customerPhone?: string;
  shippingAddress: string;
  deliveryDate?: string;
  minimumShelfLifeDays?: number;
  note?: string;
  items: OutboundItemInput[];
}
export interface OutboundAllocation {
  id: number;
  inventoryId: number;
  quantity: Quantity;
  pickedQuantity: Quantity;
  packedQuantity: Quantity;
  shippedQuantity: Quantity;
  status: string;
  inventory: {
    id: number;
    lotId: number | null;
    location: { id: number; code: string; fullPath: string | null };
    lot: { id: number; lotNo: string; expiryDate: string | null } | null;
  };
  stagingInventory: {
    id: number;
    locationId: number;
    location: { id: number; code: string };
  } | null;
  reservation: { id: number; status: string; quantity: Quantity } | null;
}
export interface OutboundLine {
  minimumShelfLifeDays?: number | null;
  id: number;
  lineId: number;
  skuId: number;
  sku: { id: number; skuCode: string; name: string; isCatchWeight?: boolean };
  uom: { code: string; name: string } | null;
  uomId?: number | null;
  weights?: Array<{
    id: number;
    actualWeight: Quantity;
    theoreticalQuantity: Quantity;
    uom: { code: string } | null;
  }>;
  requestedQuantity: Quantity;
  baseQuantity: Quantity;
  targetQuantity: Quantity;
  cancelledQuantity: Quantity;
  unitPrice: Quantity;
  actualQuantity: Quantity | null;
  billableQuantity: Quantity;
  lineAmount: Quantity;
  allocatedQuantity: number;
  reservedQuantity: number;
  pickedQuantity: number;
  packedQuantity: number;
  shippedQuantity: number;
  shortageQuantity: number;
  allocations: OutboundAllocation[];
  shortageActions: Array<{
    id: number;
    action: ShortageAction;
    quantity: Quantity;
    result: {
      note?: string;
      backorderNo?: string;
      substitutionAgreement?: {
        equivalentFactor: string;
        replacementBaseQuantity: string;
        replacementUnitPrice: string;
        customerConfirmation: string;
      };
    } | null;
  }>;
}
export interface PickTask {
  order?: Pick<OutboundOrder, 'id' | 'orderNo' | 'customerName' | 'warehouseId' | 'warehouse'>;
  createdAt?: string;
  id: number;
  taskNo: string;
  putawayTaskNos?: string[];
  status: PickTaskStatus;
  assignedTo: number | null;
  items: Array<{ id: number; allocationId: number; sequence: number }>;
}
export interface OutboundPackage {
  id: number;
  packageNo: string;
  status: PackageStatus;
  weight: Quantity | null;
  label: string | null;
  items: Array<{ id: number; allocationId: number; quantity: Quantity }>;
}
export interface OutboundOrder {
  pickingDueAt?: string | null;
  pickingOverdue?: boolean;
  minimumShelfLifeDays?: number;
  shelfLifePolicy?: {
    minimumShelfLifeDays: number;
    minimumExpiryDate: string | null;
    deliveryDateRequired: boolean;
  };
  id: number;
  orderId: number;
  orderNo: string;
  warehouseId: number;
  warehouse?: { id: number; name: string };
  status: OrderStatus;
  customerName: string;
  customerPhone: string | null;
  shippingAddress: string;
  deliveryDate: string | null;
  note: string | null;
  createdAt: string;
  carrierName: string | null;
  trackingNumber: string | null;
  items: OutboundLine[];
  pickTask: PickTask | null;
  packages: OutboundPackage[];
  backorders: Array<{ id: number; orderNo: string; status: string }>;
  progress: {
    requiredQuantity: number;
    pickedQuantity: number;
    packedQuantity: number;
    shippedQuantity: number;
    pickingPercent: number;
  };
}
export interface OrderList {
  items: OutboundOrder[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  stats: Partial<Record<OrderStatus, number>>;
}
export interface FefoResult {
  deliveryDate: string | null;
  minimumExpiryDate: string | null;
  minimumShelfLifeDays: number;
  warehouseId: number;
  allocationStrategy: string;
  hasShortage: boolean;
  items: Array<{
    lineId: number;
    skuId: number;
    requiredBaseQty: number;
    allocatedTotal: number;
    shortageQty: number;
    shortageReason: 'INSUFFICIENT_SHELF_LIFE' | 'INSUFFICIENT_STOCK' | null;
  }>;
}
export interface ConfirmPickPayload {
  warehouseId: number;
  orderNo: string;
  stagingLocationId: number;
  requestKey: string;
  picks: Array<{ allocationId: number; inventoryId: number; pickedQuantity: number }>;
}
export interface PackPayload {
  warehouseId: number;
  orderNo: string;
  packageNo: string;
  weight?: number;
  label?: string;
  items: Array<{ allocationId: number; quantity: number }>;
}

export interface DispatchPayload {
  warehouseId: string;
  orderNo: string;
  requestId: string;
  packageIds: string[];
  carrierName: string;
  trackingNumber?: string;
}
export interface OutboundDispatch {
  id: string;
  orderId: string;
  requestId: string;
  carrierName: string;
  trackingNumber: string | null;
  note: string | null;
  createdAt: string;
  createdBy: string;
  packages: Array<{
    packageId: string;
    packageNo: string;
    weight: string | null;
    contents: Array<{
      allocationId: string;
      skuId: string;
      lotId: string | null;
      quantity: string;
      stagingLocationId: string;
    }>;
  }>;
}
export interface DispatchHistory {
  items: OutboundDispatch[];
  pagination: OrderList['pagination'];
}
