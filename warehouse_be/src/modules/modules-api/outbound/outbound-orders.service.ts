import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  OUTBOUND_ORDER_INCLUDE,
  QUERY_MODE,
  REFERENCE_TYPE,
  SORT_ORDER,
  STATUS,
} from '../../../common/constant';
import { dateFilter } from '../operations/dto/operation-query.dto';
import { minimumShelfLifeDays } from '../operations/lot-policy';
import { invalidateAssignment } from '../operations/operation-assignment.service';
import {
  Tx,
  assertState,
  decimal,
} from '../operations/operations-core.service';
import { listWarehouseFilter } from '../operations/warehouse-scope';
import { CreateOutboundOrderDto } from './dto/create-outbound-order.dto';
import { OutboundListQueryDto } from './dto/outbound-list-query.dto';
import { pickingDeadline } from './outbound-schedule';
import { OutboundScheduleDto } from './dto/outbound-schedule.dto';
import { Order, live, safeNo } from './outbound-order';
import { putawayCodesForPicking } from './outbound-putaway-codes';
import type { OutboundService } from './outbound.service';

export class OutboundOrdersService {
  constructor(private readonly host: OutboundService) {}

  async pickingViews(orders: Order[]) {
    const codes = await putawayCodesForPicking(this.host.prisma, orders);
    return orders.map((order) => ({
      ...this.host.view(order),
      pick_task: order.pick_task
        ? {
            ...order.pick_task,
            putawayTaskNos: codes.get(order.pick_task.id) ?? [],
          }
        : null,
    }));
  }

  async getOrder(id: number, warehouseId: number) {
    const [result] = await this.host.pickingViews([
      await this.host.order(this.host.prisma, warehouseId, undefined, id),
    ]);
    return result;
  }

  listWarehouseFilter(warehouseId?: number): Prisma.outbound_ordersWhereInput {
    return listWarehouseFilter(this.host.prisma, warehouseId);
  }

  async listOrders(query: OutboundListQueryDto) {
    const warehouseFilter = this.host.listWarehouseFilter(query.warehouseId);
    const where: Prisma.outbound_ordersWhereInput = {
      ...warehouseFilter,
      created_at: dateFilter(query),
      ...(query.search
        ? {
            OR: [
              {
                order_no: {
                  contains: query.search,
                  mode: QUERY_MODE.INSENSITIVE,
                },
              },
              {
                customer_name: {
                  contains: query.search,
                  mode: QUERY_MODE.INSENSITIVE,
                },
              },
              {
                items: {
                  some: {
                    sku: {
                      OR: [
                        {
                          sku_code: {
                            contains: query.search,
                            mode: QUERY_MODE.INSENSITIVE,
                          },
                        },
                        {
                          name: {
                            contains: query.search,
                            mode: QUERY_MODE.INSENSITIVE,
                          },
                        },
                      ],
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };
    if (query.onlyMine) {
      const assignments = await this.host.prisma.operation_assignments.findMany(
        {
          where: {
            ...listWarehouseFilter(this.host.prisma, query.warehouseId),
            document_type: REFERENCE_TYPE.OUTBOUND,
            assigned_to: this.host.prisma.currentActorId(),
          },
          select: { document_id: true },
        },
      );
      where.id = { in: assignments.map((row) => row.document_id) };
    }
    if (query.overdue) {
      where.picking_due_at = { lt: new Date() };
      where.status = {
        notIn: [
          STATUS.STAGED,
          STATUS.PACKING,
          STATUS.PACKED,
          STATUS.PARTIALLY_SHIPPED,
          STATUS.SHIPPED,
          STATUS.CANCELLED,
        ],
      };
    } else if (query.activeOnly)
      where.status = { notIn: [STATUS.SHIPPED, STATUS.CANCELLED] };
    const filtered: Prisma.outbound_ordersWhereInput = {
      ...where,
      ...(query.returnable
        ? { status: { in: [STATUS.SHIPPED, STATUS.PARTIALLY_SHIPPED] } }
        : query.status
          ? { status: query.status }
          : {}),
      ...(query.overdue || query.activeOnly
        ? { AND: [{ status: where.status }] }
        : {}),
    };
    const [items, total, stats] = await Promise.all([
      this.host.prisma.outbound_orders.findMany({
        where: filtered,
        include: {
          ...OUTBOUND_ORDER_INCLUDE,
          warehouse: { select: { id: true, name: true } },
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy:
          query.sort === 'pickingDue'
            ? [
                { picking_due_at: { sort: 'asc', nulls: 'last' } },
                { created_at: SORT_ORDER.DESC },
                { id: SORT_ORDER.DESC },
              ]
            : [{ created_at: SORT_ORDER.DESC }, { id: SORT_ORDER.DESC }],
      }),
      this.host.prisma.outbound_orders.count({ where: filtered }),
      this.host.prisma.outbound_orders.groupBy({
        by: ['status'],
        where:
          query.onlyMine || query.overdue || query.activeOnly
            ? where
            : warehouseFilter,
        _count: true,
      }),
    ]);
    const views = await this.host.pickingViews(items);
    return {
      items: views.map((order, index) => ({
        ...order,
        warehouse: items[index].warehouse,
      })),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
      stats: Object.fromEntries(stats.map((row) => [row.status, row._count])),
    };
  }

  async buildLines(tx: Tx, items: CreateOutboundOrderDto['items']) {
    if (!items?.length)
      throw new BadRequestException('Đơn phải có ít nhất một mặt hàng');
    const result = [];
    for (const item of items) {
      await this.host.core.sku(tx, BigInt(item.skuId));
      if (decimal(item.unitPrice ?? 0).lt(0))
        throw new BadRequestException('Đơn giá không được âm');
      const base = await this.host.core.base(
        tx,
        BigInt(item.skuId),
        item.quantity,
        item.uomId,
      );
      result.push({
        minimum_shelf_life_days: item.minimumShelfLifeDays ?? 2,
        sku_id: BigInt(item.skuId),
        uom_id: item.uomId ? BigInt(item.uomId) : null,
        requested_quantity: decimal(item.quantity),
        base_quantity: base,
        target_quantity: base,
        unit_price: decimal(item.unitPrice ?? 0),
      });
    }
    return result;
  }

  validateDeliveryDate(value?: string) {
    if (
      value &&
      (!Number.isFinite(new Date(value).getTime()) ||
        new Date(value).getTime() < Math.floor(Date.now() / 60000) * 60000)
    )
      throw new BadRequestException(
        'Ngày giao dự kiến phải từ thời điểm hiện tại trở đi',
      );
  }

  async createOutboundOrder(dto: CreateOutboundOrderDto) {
    this.host.validateDeliveryDate(dto.deliveryDate);
    const due = pickingDeadline(dto.deliveryDate, dto.pickingDueAt);
    return this.host.core.write(dto.warehouseId, async (tx, actor) =>
      this.host.view(
        await tx.outbound_orders.create({
          data: {
            order_no: safeNo(dto.orderNo),
            warehouse_id: BigInt(dto.warehouseId),
            customer_name: dto.customerName,
            customer_phone: dto.customerPhone,
            shipping_address: dto.shippingAddress,
            minimum_shelf_life_days:
              dto.minimumShelfLifeDays ?? minimumShelfLifeDays(),
            delivery_date: dto.deliveryDate ? new Date(dto.deliveryDate) : null,
            picking_due_at: due,
            note: dto.note,
            created_by: actor,
            updated_by: actor,
            items: { create: await this.host.buildLines(tx, dto.items) },
          },
          include: OUTBOUND_ORDER_INCLUDE,
        }),
      ),
    );
  }

  async editOrder(id: number, dto: CreateOutboundOrderDto) {
    this.host.validateDeliveryDate(dto.deliveryDate);
    const due = pickingDeadline(dto.deliveryDate, dto.pickingDueAt);
    return this.host.core.write(dto.warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, dto.warehouseId, undefined, id);
      assertState(order.status, [STATUS.DRAFT]);
      if (order.items.some((line) => line.allocations.length > 0))
        throw new ConflictException(
          'Đơn đã có lịch sử phân bổ; hủy đơn và tạo đơn mới để thay dòng hàng',
        );
      if (dto.orderNo && dto.orderNo !== order.order_no)
        throw new BadRequestException('Không thể đổi mã đơn');
      const items = await this.host.buildLines(tx, dto.items);
      await invalidateAssignment(tx, REFERENCE_TYPE.OUTBOUND, order.id, actor);
      await tx.outbound_order_lines.deleteMany({
        where: { order_id: order.id },
      });
      return this.host.view(
        await tx.outbound_orders.update({
          where: { id: order.id },
          data: {
            customer_name: dto.customerName,
            customer_phone: dto.customerPhone,
            shipping_address: dto.shippingAddress,
            minimum_shelf_life_days:
              dto.minimumShelfLifeDays ?? minimumShelfLifeDays(),
            delivery_date: dto.deliveryDate ? new Date(dto.deliveryDate) : null,
            picking_due_at: due,
            note: dto.note,
            updated_by: actor,
            items: { create: items },
          },
          include: OUTBOUND_ORDER_INCLUDE,
        }),
      );
    });
  }

  async updateSchedule(id: number, dto: OutboundScheduleDto) {
    this.validateDeliveryDate(dto.deliveryDate);
    const due = pickingDeadline(dto.deliveryDate, dto.pickingDueAt);
    return this.host.core.write(BigInt(dto.warehouseId), async (tx, actor) => {
      const order = await this.host.order(
        tx,
        BigInt(dto.warehouseId),
        undefined,
        id,
      );
      assertState(order.status, [
        STATUS.DRAFT,
        STATUS.ALLOCATED,
        STATUS.SHORTAGE,
        STATUS.RESERVED,
      ]);
      if (order.items.flatMap(live).some((a) => a.picked_quantity.gt(0)))
        throw new ConflictException('Không đổi lịch sau lần soạn đầu tiên.');
      const delivery = new Date(dto.deliveryDate);
      await this.host.assertAllocationLots(
        tx,
        { ...order, delivery_date: delivery },
        order.items.flatMap(live),
      );
      await invalidateAssignment(tx, REFERENCE_TYPE.OUTBOUND, order.id, actor);
      return this.host.view(
        await tx.outbound_orders.update({
          where: { id: order.id },
          data: {
            delivery_date: delivery,
            picking_due_at: due,
            updated_by: actor,
          },
          include: OUTBOUND_ORDER_INCLUDE,
        }),
      );
    });
  }

  async cancelOrder(id: number, warehouseId: number) {
    return this.host.core.write(warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, warehouseId, undefined, id);
      if (order.status === STATUS.CANCELLED)
        return { ...this.host.view(order), replayed: true };
      assertState(order.status, [
        STATUS.DRAFT,
        STATUS.ALLOCATED,
        STATUS.SHORTAGE,
        STATUS.RESERVED,
        STATUS.PICKING,
        STATUS.STAGED,
        STATUS.PACKING,
        STATUS.PACKED,
      ]);
      for (const line of order.items)
        for (const allocation of live(line)) {
          await this.host.releaseAllocation(tx, allocation, actor);
          if (allocation.picked_quantity.greaterThan(0)) {
            const stagingRes =
              await tx.inventory_reservations.findUniqueOrThrow({
                where: { id: allocation.staging_reservation_id },
              });
            await this.host.core.reserveBalance(
              tx,
              allocation.staging_inventory_id,
              stagingRes.quantity.negated(),
            );
            await tx.inventory_reservations.update({
              where: { id: stagingRes.id },
              data: {
                status: STATUS.RELEASED,
                released_at: new Date(),
                updated_by: actor,
              },
            });
            await this.host.core.move(
              tx,
              actor,
              {
                warehouseId: order.warehouse_id,
                code: REFERENCE_TYPE.CANCEL_PICK,
                no: order.order_no,
                lineId: line.id.toString(),
              },
              allocation.staging_inventory.location_id,
              allocation.inventory.location_id,
              line.sku_id,
              allocation.inventory.lot_id,
              allocation.picked_quantity,
              `CANCEL:${order.id}:${allocation.id}`,
            );
          }
        }
      await tx.outbound_packages.updateMany({
        where: { order_id: order.id },
        data: { status: STATUS.CANCELLED, updated_by: actor },
      });
      if (order.pick_task)
        await tx.pick_tasks.update({
          where: { id: order.pick_task.id },
          data: { status: STATUS.CANCELLED, updated_by: actor },
        });
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: { status: STATUS.CANCELLED, updated_by: actor },
      });
      return this.host.view(
        await this.host.order(tx, warehouseId, undefined, id),
      );
    });
  }
}
