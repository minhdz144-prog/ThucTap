import { OutboundAvailabilityService } from './outbound-availability.service';
import { OutboundAvailabilityDto } from './dto/outbound-availability.dto';
import { OUTBOUND_ORDER_INCLUDE, STATUS } from '../../../common/constant';
import { OutboundAllocationService } from './outbound-allocation.service';
import { OutboundOrdersService } from './outbound-orders.service';
import { OutboundPackingService } from './outbound-packing.service';
import { OutboundPickingService } from './outbound-picking.service';
import { commercialQuantities } from './outbound-quantities';
import { OutboundShortageService } from './outbound-shortage.service';

import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { addCalendarDays, businessToday } from '../operations/expiry-date';
import { minimumShelfLifeDays } from '../operations/lot-policy';
import {
  OperationsCoreService,
  Tx,
  number,
  sum,
} from '../operations/operations-core.service';
import { AllocateOutboundDto } from './dto/allocate-outbound.dto';
import { CatchWeightDto } from './dto/catch-weight.dto';
import { ConfirmPickDto } from './dto/confirm-pick.dto';
import { CreateOutboundOrderDto } from './dto/create-outbound-order.dto';
import { CreatePickTaskDto } from './dto/create-pick-task.dto';
import {
  DispatchHistoryQueryDto,
  DispatchOutboundDto,
} from './dto/dispatch-outbound.dto';
import { HandleShortageDto } from './dto/handle-shortage.dto';
import { OutboundListQueryDto } from './dto/outbound-list-query.dto';
import { PackOutboundDto } from './dto/pack-outbound.dto';
import { ReceiveReturnDto } from './dto/receive-return.dto';
import { ReserveOutboundDto } from './dto/reserve-outbound.dto';
import { ShipOutboundDto } from './dto/ship-outbound.dto';
import { OutboundReturnsService } from './outbound-returns.service';
import { OutboundShippingService } from './outbound-shipping.service';

import { OutboundScheduleDto } from './dto/outbound-schedule.dto';
import { Order, OrderLine, live } from './outbound-order';

@Injectable()
export class OutboundService {
  private readonly orders = new OutboundOrdersService(this);
  private readonly allocation = new OutboundAllocationService(this);
  private readonly shortage = new OutboundShortageService(this);
  private readonly picking = new OutboundPickingService(this);
  private readonly packing = new OutboundPackingService(this);
  readonly prisma: PrismaService;
  constructor(readonly core: OperationsCoreService) {
    this.prisma = core.prisma;
  }

  async order(tx: Tx, warehouseId: number | bigint, no?: string, id?: number) {
    this.core.scope(BigInt(warehouseId));
    const order = await tx.outbound_orders.findFirst({
      where: {
        warehouse_id: BigInt(warehouseId),
        ...(id ? { id: BigInt(id) } : { order_no: no }),
      },
      include: OUTBOUND_ORDER_INCLUDE,
    });
    if (!order || (!id && !no))
      throw new NotFoundException('Đơn xuất không tồn tại trong kho');
    return order;
  }

  view(order: Order) {
    const items = order.items.map((line) => {
      const allocations = live(line);
      return {
        ...line,
        lineId: line.id,
        ...commercialQuantities(
          line,
          order.status === STATUS.SHIPPED ||
            order.status === STATUS.PARTIALLY_SHIPPED
            ? sum(allocations.map((a) => a.shipped_quantity))
            : line.target_quantity,
        ),
        allocatedQuantity: number(sum(allocations.map((a) => a.quantity))),
        reservedQuantity: number(
          sum(
            allocations
              .flatMap((a) => [a.reservation, a.staging_reservation])
              .filter((r) => r?.status === STATUS.ACTIVE)
              .map((r) => r!.quantity),
          ),
        ),
        pickedQuantity: number(sum(allocations.map((a) => a.picked_quantity))),
        packedQuantity: number(sum(allocations.map((a) => a.packed_quantity))),
        shippedQuantity: number(
          sum(allocations.map((a) => a.shipped_quantity)),
        ),
        shortageQuantity: number(
          Prisma.Decimal.max(
            0,
            line.target_quantity.minus(sum(allocations.map((a) => a.quantity))),
          ),
        ),
        allocations: line.allocations,
      };
    });
    const required = sum(order.items.map((l) => l.target_quantity));
    const picked = sum(items.map((l) => l.pickedQuantity));
    return {
      ...order,
      pickingOverdue: Boolean(
        order.picking_due_at &&
          order.picking_due_at < new Date() &&
          ![
            STATUS.STAGED,
            STATUS.PACKING,
            STATUS.PACKED,
            STATUS.PARTIALLY_SHIPPED,
            STATUS.SHIPPED,
            STATUS.CANCELLED,
          ].includes(order.status as typeof STATUS.STAGED) &&
          order.items.some((line) =>
            sum(live(line).map((a) => a.picked_quantity)).lt(
              line.target_quantity,
            ),
          ),
      ),
      orderId: order.id,
      orderNo: order.order_no,
      warehouseId: order.warehouse_id,
      shelfLifePolicy: {
        minimumShelfLifeDays:
          order.minimum_shelf_life_days ?? minimumShelfLifeDays(),
        minimumExpiryDate: order.delivery_date
          ? addCalendarDays(
              businessToday(order.delivery_date),
              order.minimum_shelf_life_days ?? minimumShelfLifeDays(),
            )
              .toISOString()
              .slice(0, 10)
          : null,
        deliveryDateRequired: order.items.some(
          (line) => line.sku?.is_expiry_tracked,
        ),
      },
      items,
      progress: {
        requiredQuantity: number(required),
        pickedQuantity: number(picked),
        packedQuantity: number(sum(items.map((l) => l.packedQuantity))),
        shippedQuantity: number(sum(items.map((l) => l.shippedQuantity))),
        pickingPercent: required.isZero()
          ? 100
          : number(picked.div(required).mul(100).toDecimalPlaces(2)),
      },
    };
  }

  async pickingViews(orders: Order[]) {
    return this.orders.pickingViews(orders);
  }

  async getOrder(id: number, warehouseId: number) {
    return this.orders.getOrder(id, warehouseId);
  }
  listWarehouseFilter(warehouseId?: number): Prisma.outbound_ordersWhereInput {
    return this.orders.listWarehouseFilter(warehouseId);
  }

  async listOrders(query: OutboundListQueryDto) {
    return this.orders.listOrders(query);
  }

  async buildLines(tx: Tx, items: CreateOutboundOrderDto['items']) {
    return this.orders.buildLines(tx, items);
  }
  validateDeliveryDate(value?: string) {
    return this.orders.validateDeliveryDate(value);
  }
  async createOutboundOrder(dto: CreateOutboundOrderDto) {
    return this.orders.createOutboundOrder(dto);
  }
  async updateSchedule(id: number, dto: OutboundScheduleDto) {
    return this.orders.updateSchedule(id, dto);
  }
  async editOrder(id: number, dto: CreateOutboundOrderDto) {
    return this.orders.editOrder(id, dto);
  }

  async plan(
    tx: Tx,
    warehouseId: bigint,
    lines: Array<{
      id?: bigint;
      sku_id: bigint;
      target_quantity: Prisma.Decimal;
      minimum_shelf_life_days?: number | null;
    }>,
    deliveryDate?: Date | null,
    shelfLifeDays = minimumShelfLifeDays(),
  ) {
    return this.allocation.plan(
      tx,
      warehouseId,
      lines,
      deliveryDate,
      shelfLifeDays,
    );
  }

  async availability(query: OutboundAvailabilityDto) {
    return new OutboundAvailabilityService(this.core).get(query);
  }

  async allocateOutboundFEFO(dto: AllocateOutboundDto) {
    return this.allocation.allocateOutboundFEFO(dto);
  }

  async reserveOutbound(dto: ReserveOutboundDto) {
    return this.allocation.reserveOutbound(dto);
  }

  /** Validate fresh rows under locks, including retained reservations and staged goods. */
  async assertAllocationLots(
    tx: Tx,
    order: Order,
    allocations: OrderLine['allocations'],
    staged = false,
  ) {
    return this.allocation.assertAllocationLots(tx, order, allocations, staged);
  }

  async releaseAllocation(
    tx: Tx,
    allocation: OrderLine['allocations'][number],
    actor: bigint,
  ) {
    return this.allocation.releaseAllocation(tx, allocation, actor);
  }
  async releaseReservations(
    id: number,
    warehouseId: number,
    reservationId?: number,
  ) {
    return this.allocation.releaseReservations(id, warehouseId, reservationId);
  }

  selectLine(order: Order, skuId: number, lineId?: number) {
    return this.shortage.selectLine(order, skuId, lineId);
  }

  async handleShortage(dto: HandleShortageDto) {
    return this.shortage.handleShortage(dto);
  }

  async handlePickingShortage(
    tx: Tx,
    actor: bigint,
    order: Order,
    dto: HandleShortageDto,
    fingerprint: string,
  ) {
    return this.shortage.handlePickingShortage(
      tx,
      actor,
      order,
      dto,
      fingerprint,
    );
  }

  async createPickTask(dto: CreatePickTaskDto) {
    return this.picking.createPickTask(dto);
  }

  async startPick(id: number, warehouseId: number) {
    return this.picking.startPick(id, warehouseId);
  }

  async confirmPick(dto: ConfirmPickDto) {
    return this.picking.confirmPick(dto);
  }

  async recordCatchWeight(dto: CatchWeightDto) {
    return this.picking.recordCatchWeight(dto);
  }

  async pack(dto: PackOutboundDto) {
    return this.packing.pack(dto);
  }

  async confirmPack(id: number, warehouseId: number) {
    return this.packing.confirmPack(id, warehouseId);
  }

  async cancelPack(id: number, warehouseId: number) {
    return this.packing.cancelPack(id, warehouseId);
  }

  async shipOutbound(dto: ShipOutboundDto) {
    return new OutboundShippingService(this.core, this).shipOutbound(dto);
  }

  async dispatch(dto: DispatchOutboundDto) {
    return new OutboundShippingService(this.core, this).dispatch(dto);
  }

  async dispatchHistory(id: string, query: DispatchHistoryQueryDto) {
    return new OutboundShippingService(this.core, this).history(id, query);
  }

  async cancelOrder(id: number, warehouseId: number) {
    return this.orders.cancelOrder(id, warehouseId);
  }

  async listPickTasks(query: OutboundListQueryDto) {
    return this.picking.listPickTasks(query);
  }
  async getPickTask(id: number, warehouseId: number) {
    return this.picking.getPickTask(id, warehouseId);
  }
  async receiveReturn(dto: ReceiveReturnDto) {
    return new OutboundReturnsService(this.core).receive(dto);
  }
}

export type { OrderLine } from './outbound-order';
