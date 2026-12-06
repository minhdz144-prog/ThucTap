import {
  ORDER_STATUS,
  COUNT_STATUS,
  ORDER_STATUS_LABELS,
  MOVEMENT_STATUS,
  RECEIPT_STATUS,
  ROUTES,
  TASK_STATUS,
  WORKFLOW_KIND,
} from '@/constants';
import { outboundWorkflowTab } from '@/features/outbound/utils/outbound-tabs';
import type { CycleCountRow } from '@/features/cycle-counts/types/cycle-count.types';
import type { OutboundOrder } from '@/features/outbound/types/outbound.types';
import type { WorkingWarehouse } from '@/features/auth/context/session-context';
import type { Receipt } from '@/features/inbound/types/inbound.types';
import type {
  MovementDocument,
  WorkflowKind,
} from '@/features/warehouse-workflows/types/warehouse-workflow.types';

export interface DashboardTask {
  key: string;
  kind: string;
  code: string;
  title: string;
  detail: string;
  status: string;
  tone: string;
  route: string;
}

export function receiptDashboardTasks(receipts: Receipt[]): DashboardTask[] {
  return receipts
    .filter((receipt) => receipt.status === RECEIPT_STATUS.DRAFT)
    .map((receipt) => ({
      key: `receipt:${receipt.warehouse.id}:${receipt.id}`,
      kind: 'GR',
      code: receipt.receiptNo,
      title: `Xác nhận phiếu nhập từ ${receipt.supplier.name}`,
      detail: `${receipt.items.length} dòng · ${receipt.warehouse.name}`,
      status: TASK_STATUS.PENDING,
      tone: 'bg-[#E7F4ED] text-[#21744F]',
      route: ROUTES.INBOUND,
    }));
}

export function movementDashboardTasks(
  kind: WorkflowKind,
  documents: MovementDocument[],
  warehouses: WorkingWarehouse[]
): DashboardTask[] {
  const statuses: Record<string, string> = {
    [MOVEMENT_STATUS.REQUESTED]: TASK_STATUS.PENDING,
    [MOVEMENT_STATUS.IN_PROGRESS]: TASK_STATUS.IN_PROGRESS,
    [MOVEMENT_STATUS.CONFIRMED]: TASK_STATUS.COMPLETED,
  };
  const putaway = kind === WORKFLOW_KIND.PUTAWAY;
  return documents
    .filter((document) => statuses[document.status])
    .map((document) => ({
      key: `${kind}:${document.warehouseId}:${document.id}`,
      kind: putaway ? 'PA' : 'TR',
      code: document.taskNo,
      title: `${putaway ? 'Cất hàng' : 'Điều chuyển'} · ${document.items.map((item) => item.sku.skuCode).join(', ')}`,
      detail: `${document.items.length} dòng · ${warehouses.find((warehouse) => warehouse.id === String(document.warehouseId))?.name ?? `Kho #${document.warehouseId}`}`,
      status: statuses[document.status],
      tone: putaway ? 'bg-[#E7F4ED] text-[#21744F]' : 'bg-[#E4EFFF] text-[#2563A8]',
      route: putaway ? ROUTES.PUTAWAY : ROUTES.TRANSFER,
    }));
}

export function outboundDashboardTasks(orders: OutboundOrder[]): DashboardTask[] {
  return orders.map((order) => ({
    key: `outbound:${order.warehouseId}:${order.id}`,
    kind: 'SO',
    code: order.orderNo,
    title: `${order.customerName} · ${order.pickingOverdue ? 'Quá hạn soạn' : ORDER_STATUS_LABELS[order.status]}`,
    detail: `${order.warehouse?.name ?? `Kho #${order.warehouseId}`} · ${order.pickingDueAt ? `Hạn soạn ${new Date(order.pickingDueAt).toLocaleString('vi-VN')}` : 'Chưa đặt hạn soạn'}`,
    status: [
      ORDER_STATUS.DRAFT,
      ORDER_STATUS.ALLOCATED,
      ORDER_STATUS.SHORTAGE,
      ORDER_STATUS.RESERVED,
    ].includes(order.status as typeof ORDER_STATUS.DRAFT)
      ? TASK_STATUS.PENDING
      : TASK_STATUS.IN_PROGRESS,
    tone: order.pickingOverdue ? 'bg-rose-100 text-rose-800' : 'bg-[#E4EFFF] text-[#2563A8]',
    route: `${ROUTES.OUTBOUND}?orderId=${order.id}&orderWarehouseId=${order.warehouseId}&step=${outboundWorkflowTab(order.status)}`,
  }));
}

export function countDashboardTasks(counts: CycleCountRow[]): DashboardTask[] {
  return counts.map((count) => ({
    key: `count:${count.warehouseId}:${count.id}`,
    kind: 'CC',
    code: `CC #${count.id}`,
    title: `${count.locationCode} · ${count.status === COUNT_STATUS.PENDING_APPROVAL ? 'Duyệt chênh lệch' : 'Tiếp tục kiểm kê'}`,
    detail: `${count.itemCount} dòng · ${count.createdByName}`,
    status:
      count.status === COUNT_STATUS.PENDING_APPROVAL
        ? TASK_STATUS.PENDING
        : TASK_STATUS.IN_PROGRESS,
    tone: 'bg-amber-100 text-amber-800',
    route: ROUTES.CYCLE_COUNTS,
  }));
}
