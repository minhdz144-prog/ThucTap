import {
  INVENTORY_ENDPOINT,
  DEFAULT_PAGINATION,
  INBOUND_ENDPOINTS,
  RECEIPT_STATUS,
  COUNT_STATUS,
} from '@/constants';
import { cycleCountService } from '@/features/cycle-counts/services/cycle-count.service';
import { outboundService } from '@/features/outbound/services/outbound.service';
import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import { movementDocumentService } from '@/features/warehouse-workflows/services/movement-document.service';
import type { WorkflowKind } from '@/features/warehouse-workflows/types/warehouse-workflow.types';
import type { InventorySummary } from '@/features/inventory/types/inventory.types';
import type { Receipt } from '@/features/inbound/types/inbound.types';

export type InventoryOverview = InventorySummary;

export const dashboardService = {
  async getCountOverview(warehouseId?: number) {
    const [working, pending] = await Promise.all(
      [COUNT_STATUS.IN_PROGRESS, COUNT_STATUS.PENDING_APPROVAL].map((status) =>
        cycleCountService.list({
          warehouseId: warehouseId === undefined ? undefined : String(warehouseId),
          status,
          page: 1,
          limit: DEFAULT_PAGINATION.MAX_PAGE_SIZE,
        })
      )
    );
    return {
      items: [...pending.items, ...working.items].slice(0, DEFAULT_PAGINATION.MAX_PAGE_SIZE),
      pendingCount: pending.pagination.total,
    };
  },
  async getOutboundOverview(warehouseId?: number, onlyMine = false) {
    return outboundService.list({
      warehouseId,
      page: 1,
      pageSize: DEFAULT_PAGINATION.MAX_PAGE_SIZE,
      activeOnly: true,
      sort: 'pickingDue',
      onlyMine,
    });
  },
  async getMovementOverview(kind: WorkflowKind, warehouseId?: number) {
    return movementDocumentService.list(kind, {
      warehouseId,
      page: 1,
      pageSize: DEFAULT_PAGINATION.MAX_PAGE_SIZE,
    });
  },
  async getReceiptOverview(warehouseId?: number) {
    return (
      await apiClient.get<ApiResponse<{ items: Receipt[]; stats: Record<string, number> }>>(
        `${INBOUND_ENDPOINTS.RECEIPTS}/list`,
        {
          warehouseId,
          page: 1,
          pageSize: DEFAULT_PAGINATION.MAX_PAGE_SIZE,
          status: RECEIPT_STATUS.DRAFT,
        }
      )
    ).data;
  },
  async getInventoryOverview(warehouseId: number | null): Promise<InventoryOverview> {
    return (
      await apiClient.get<ApiResponse<InventorySummary>>(`${INVENTORY_ENDPOINT}/summary`, {
        warehouseId: warehouseId ?? undefined,
      })
    ).data;
  },
};
