'use client';

import { useCallback, useState } from 'react';
import { TASK_STATUS, PERMISSION, WORKFLOW_KIND } from '@/constants';
import { useWmsSession } from '@/features/auth/context/session-context';
import { dashboardService } from '@/features/dashboard/services/dashboard.service';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import {
  countDashboardTasks,
  outboundDashboardTasks,
  movementDashboardTasks,
  receiptDashboardTasks,
} from '../utils/dashboard-tasks';

export function useDashboardPage() {
  const { user, can, canAccess, workingWarehouse, warehouses } = useWmsSession();
  const [onlyMine, setOnlyMine] = useState(false);
  const [tab, setTab] = useState<string>(TASK_STATUS.ALL);
  const warehouseId = workingWarehouse.id ? Number(workingWarehouse.id) : undefined;
  const scope = `${user.id}:${workingWarehouse.key}`;
  const inventoryFetch = useCallback(
    () => dashboardService.getInventoryOverview(warehouseId ?? null),
    [warehouseId]
  );
  const inventory = useScopedResource(
    `${scope}:inventory`,
    can(PERMISSION.INVENTORY.READ),
    inventoryFetch
  );
  const receiptFetch = useCallback(
    () => dashboardService.getReceiptOverview(warehouseId),
    [warehouseId]
  );
  const receipts = useScopedResource(
    `${scope}:receipts`,
    can(PERMISSION.INBOUND.CREATE),
    receiptFetch
  );
  const putawayFetch = useCallback(
    () => dashboardService.getMovementOverview(WORKFLOW_KIND.PUTAWAY, warehouseId),
    [warehouseId]
  );
  const putaway = useScopedResource(
    `${scope}:putaway`,
    can(PERMISSION.PUTAWAY.CONFIRM),
    putawayFetch
  );
  const transferFetch = useCallback(
    () => dashboardService.getMovementOverview(WORKFLOW_KIND.TRANSFER, warehouseId),
    [warehouseId]
  );
  const transfers = useScopedResource(
    `${scope}:transfers`,
    can(PERMISSION.TRANSFER.CREATE),
    transferFetch
  );
  const outboundFetch = useCallback(
    () => dashboardService.getOutboundOverview(warehouseId, onlyMine),
    [warehouseId, onlyMine]
  );
  const outbound = useScopedResource(
    `${scope}:outbound:${onlyMine}`,
    can(PERMISSION.OUTBOUND.READ),
    outboundFetch
  );
  const countFetch = useCallback(
    () => dashboardService.getCountOverview(warehouseId),
    [warehouseId]
  );
  const counts = useScopedResource(`${scope}:counts`, can(PERMISSION.STOCK.READ), countFetch);
  const allowedTasks = [
    ...countDashboardTasks(counts.data?.items ?? []),
    ...outboundDashboardTasks(outbound.data?.items ?? []),
    ...receiptDashboardTasks(receipts.data?.items ?? []),
    ...movementDashboardTasks(WORKFLOW_KIND.PUTAWAY, putaway.data?.items ?? [], warehouses),
    ...movementDashboardTasks(WORKFLOW_KIND.TRANSFER, transfers.data?.items ?? [], warehouses),
  ];
  const tabs = [
    TASK_STATUS.ALL,
    TASK_STATUS.PENDING,
    TASK_STATUS.IN_PROGRESS,
    TASK_STATUS.COMPLETED,
  ].map((label) => ({
    label,
    count:
      label === TASK_STATUS.ALL
        ? allowedTasks.length
        : allowedTasks.filter((task) => task.status === label).length,
  }));
  const tasksLoading =
    counts.loading || outbound.loading || receipts.loading || putaway.loading || transfers.loading;
  const taskErrors = [
    counts.error,
    outbound.error,
    receipts.error,
    putaway.error,
    transfers.error,
  ].filter(Boolean);
  const pendingCount =
    (counts.data?.pendingCount ?? 0) +
    (outbound.data?.stats.DRAFT ?? 0) +
    (outbound.data?.stats.ALLOCATED ?? 0) +
    (outbound.data?.stats.SHORTAGE ?? 0) +
    (outbound.data?.stats.RESERVED ?? 0) +
    (receipts.data?.stats.DRAFT ?? 0) +
    (putaway.data?.stats.REQUESTED ?? 0) +
    (transfers.data?.stats.REQUESTED ?? 0);
  return {
    can,
    onlyMine,
    setOnlyMine,
    canAccess,
    tab,
    setTab,
    allowedTasks,
    pendingCount,
    tabs,
    visibleTasks:
      tab === TASK_STATUS.ALL ? allowedTasks : allowedTasks.filter((task) => task.status === tab),
    inventory: inventory.data,
    inventoryLoading: inventory.loading,
    inventoryError: inventory.error,
    tasksLoading,
    tasksError: taskErrors.length
      ? `Không thể tải đầy đủ công việc. ${taskErrors.join(' ')}`
      : undefined,
    reloadTasks: async () => {
      await Promise.all([
        outbound.reload(),
        receipts.reload(),
        putaway.reload(),
        transfers.reload(),
      ]);
    },
    warehouseName: workingWarehouse.name,
  };
}
