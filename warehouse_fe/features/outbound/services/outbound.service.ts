import { OUTBOUND_ENDPOINTS } from '@/constants';

import type { OperationFilters } from '@/lib/operation-filters';
import { apiClient, type ApiReadScope } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type {
  CreateOutboundOrderPayload,
  FefoResult,
  OutboundOrder,
  OrderList,
  PickTask,
  ShortageAction,
  ConfirmPickPayload,
  PackPayload,
  OutboundPackage,
  OrderStatus,
  OutboundAllocation,
  DispatchPayload,
  OutboundDispatch,
  DispatchHistory,
} from '../types/outbound.types';
const scoped = (path: string, warehouseId: number) => `${path}?warehouseId=${warehouseId}`;
export const outboundService = {
  async listPage(filters: OperationFilters, scope: ApiReadScope, signal?: AbortSignal) {
    return (
      await apiClient.read<ApiResponse<OrderList>>(
        OUTBOUND_ENDPOINTS.ORDERS,
        { ...filters, warehouseId: scope.warehouseId ?? undefined },
        scope,
        signal
      )
    ).data;
  },
  async dispatch(payload: DispatchPayload) {
    return (
      await apiClient.post<
        ApiResponse<{ order: OutboundOrder; dispatch: OutboundDispatch; replayed: boolean }>
      >(OUTBOUND_ENDPOINTS.DISPATCH, payload)
    ).data;
  },
  async dispatchHistory(id: string, warehouseId: string, page: number) {
    return (
      await apiClient.get<ApiResponse<DispatchHistory>>(OUTBOUND_ENDPOINTS.DISPATCH_HISTORY(id), {
        warehouseId,
        page,
        pageSize: 10,
      })
    ).data;
  },
  async updateSchedule(
    id: number,
    body: { warehouseId: string; deliveryDate: string; pickingDueAt: string | null }
  ) {
    return (
      await apiClient.patch<ApiResponse<OutboundOrder>>(
        `${OUTBOUND_ENDPOINTS.ORDER(id)}/schedule`,
        body
      )
    ).data;
  },
  async editOrder(id: number, body: CreateOutboundOrderPayload) {
    return (await apiClient.patch<ApiResponse<OutboundOrder>>(OUTBOUND_ENDPOINTS.ORDER(id), body))
      .data;
  },
  async cancelOrder(id: number, warehouseId: number) {
    return (
      await apiClient.post<ApiResponse<OutboundOrder>>(
        scoped(OUTBOUND_ENDPOINTS.CANCEL(id), warehouseId),
        {}
      )
    ).data;
  },
  async releaseOne(id: number, reservationId: number, warehouseId: number) {
    return (
      await apiClient.post<ApiResponse<OutboundOrder>>(
        scoped(OUTBOUND_ENDPOINTS.RELEASE_ONE(id, reservationId), warehouseId),
        {}
      )
    ).data;
  },
  async catchWeight(body: {
    warehouseId: number;
    orderNo: string;
    lineId: number;
    skuId: number;
    theoreticalQuantity: number;
    actualWeight: number;
    uomId: number;
    note?: string;
  }) {
    return (
      await apiClient.post<
        ApiResponse<{
          id: number;
          actualWeight: number | string;
          weightVariance: number;
          variancePercentage: number;
        }>
      >(OUTBOUND_ENDPOINTS.CATCH_WEIGHT, body)
    ).data;
  },
  async listPickTasks(query: {
    warehouseId?: number;
    page: number;
    pageSize: number;
    search?: string;
    status?: string;
  }) {
    return (
      await apiClient.get<
        ApiResponse<{
          items: PickTask[];
          pagination: OrderList['pagination'];
          stats: Record<string, number>;
        }>
      >(OUTBOUND_ENDPOINTS.PICK_TASKS, query)
    ).data;
  },
  async getPickTask(id: number, warehouseId: number) {
    return (
      await apiClient.get<ApiResponse<OutboundOrder>>(OUTBOUND_ENDPOINTS.PICK_TASK(id), {
        warehouseId,
      })
    ).data;
  },
  async allocations(id: number, warehouseId: number) {
    return (
      await apiClient.get<ApiResponse<OutboundAllocation[]>>(OUTBOUND_ENDPOINTS.ALLOCATIONS(id), {
        warehouseId,
      })
    ).data;
  },
  async reservations(id: number, warehouseId: number) {
    return (
      await apiClient.get<
        ApiResponse<
          Array<{
            allocationId: number;
            sourceReservation: OutboundAllocation['reservation'];
            stagingReservationId: number | null;
            stagingReservation: OutboundAllocation['reservation'];
          }>
        >
      >(OUTBOUND_ENDPOINTS.RESERVATIONS(id), { warehouseId })
    ).data;
  },
  async shortages(id: number, warehouseId: number) {
    return (
      await apiClient.get<
        ApiResponse<
          Array<{
            lineId: number;
            skuId: number;
            shortageQuantity: number;
            actions: OutboundOrder['items'][number]['shortageActions'];
          }>
        >
      >(OUTBOUND_ENDPOINTS.SHORTAGES(id), { warehouseId })
    ).data;
  },
  async packages(id: number, warehouseId: number) {
    return (
      await apiClient.get<ApiResponse<OutboundPackage[]>>(OUTBOUND_ENDPOINTS.ORDER_PACKAGES(id), {
        warehouseId,
      })
    ).data;
  },
  async list(params: {
    warehouseId?: number;
    page: number;
    pageSize: number;
    search?: string;
    status?: OrderStatus;
    returnable?: boolean;
    sort?: 'created' | 'pickingDue';
    activeOnly?: boolean;
    onlyMine?: boolean;
    overdue?: boolean;
  }) {
    return (await apiClient.get<ApiResponse<OrderList>>(OUTBOUND_ENDPOINTS.ORDERS, params)).data;
  },
  async get(id: number, warehouseId: number) {
    return (
      await apiClient.get<ApiResponse<OutboundOrder>>(OUTBOUND_ENDPOINTS.ORDER(id), { warehouseId })
    ).data;
  },
  async createOrder(payload: CreateOutboundOrderPayload) {
    return (await apiClient.post<ApiResponse<OutboundOrder>>(OUTBOUND_ENDPOINTS.ORDERS, payload))
      .data;
  },
  async allocate(payload: { warehouseId: number; orderNo: string }) {
    return (await apiClient.post<ApiResponse<FefoResult>>(OUTBOUND_ENDPOINTS.ALLOCATE, payload))
      .data;
  },
  async reserve(payload: {
    warehouseId: number;
    orderNo: string;
    allocations: Array<{ inventoryId: number; quantity: number }>;
  }) {
    return (await apiClient.post<ApiResponse<OutboundOrder>>(OUTBOUND_ENDPOINTS.RESERVE, payload))
      .data;
  },
  async handleShortage(payload: {
    missingQuantity?: string | number;
    equivalentFactor?: string;
    customerConfirmation?: string;
    substitutionReason?: string;
    customerConfirmedAt?: string;
    requestKey?: string;
    warehouseId: number;
    orderNo: string;
    lineId: number;
    skuId: number;
    action: ShortageAction;
    substituteSkuId?: number;
    note?: string;
  }) {
    return (
      await apiClient.post<ApiResponse<{ backorderNo?: string }>>(
        OUTBOUND_ENDPOINTS.SHORTAGE,
        payload
      )
    ).data;
  },
  async release(id: number, warehouseId: number) {
    return (
      await apiClient.post<ApiResponse<OutboundOrder>>(
        scoped(OUTBOUND_ENDPOINTS.RELEASE(id), warehouseId),
        {}
      )
    ).data;
  },
  async createPickTask(payload: { warehouseId: number; orderNo: string }) {
    return (await apiClient.post<ApiResponse<PickTask>>(OUTBOUND_ENDPOINTS.PICK_TASKS, payload))
      .data;
  },
  async startPick(id: number, warehouseId: number) {
    return (
      await apiClient.post<ApiResponse<PickTask>>(
        scoped(OUTBOUND_ENDPOINTS.START_PICK(id), warehouseId),
        {}
      )
    ).data;
  },
  async confirmPick(payload: ConfirmPickPayload) {
    return (
      await apiClient.post<ApiResponse<OutboundOrder>>(OUTBOUND_ENDPOINTS.CONFIRM_PICK, payload)
    ).data;
  },
  async pack(payload: PackPayload) {
    return (
      await apiClient.post<ApiResponse<OutboundPackage>>(OUTBOUND_ENDPOINTS.PACKAGES, payload)
    ).data;
  },
  async confirmPack(id: number, warehouseId: number) {
    return (
      await apiClient.post<ApiResponse<OutboundOrder>>(
        scoped(OUTBOUND_ENDPOINTS.CONFIRM_PACK(id), warehouseId),
        {}
      )
    ).data;
  },
  async cancelPack(id: number, warehouseId: number) {
    return (
      await apiClient.post<ApiResponse<OutboundPackage>>(
        scoped(OUTBOUND_ENDPOINTS.CANCEL_PACK(id), warehouseId),
        {}
      )
    ).data;
  },
  async ship(payload: {
    warehouseId: number;
    orderNo: string;
    stagingLocationId: number;
    carrierName: string;
    trackingNumber?: string;
    items: Array<{ skuId: number; lotId?: number; quantity: number }>;
  }) {
    return (await apiClient.post<ApiResponse<OutboundOrder>>(OUTBOUND_ENDPOINTS.SHIP, payload))
      .data;
  },
};
