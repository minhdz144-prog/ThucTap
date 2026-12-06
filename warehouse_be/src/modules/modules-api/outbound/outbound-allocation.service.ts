import { outboundStock, assertStockDelivery } from './outbound-stock-policy';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ALLOCATION_STRATEGY,
  REFERENCE_TYPE,
  STATUS,
} from '../../../common/constant';
import {
  assertOutboundLot,
  minimumOutboundExpiry,
  minimumShelfLifeDays,
  outboundLotEligible,
} from '../operations/lot-policy';
import { invalidateAssignment } from '../operations/operation-assignment.service';
import {
  Tx,
  assertState,
  decimal,
  number,
  positive,
  sum,
} from '../operations/operations-core.service';
import { AllocateOutboundDto } from './dto/allocate-outbound.dto';
import { ReserveOutboundDto } from './dto/reserve-outbound.dto';
import { allocationShelfLife } from './outbound-schedule';
import { Order, OrderLine, live } from './outbound-order';
import type { OutboundService } from './outbound.service';

export class OutboundAllocationService {
  constructor(private readonly host: OutboundService) {}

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
    const minimumExpiry = minimumOutboundExpiry(
      deliveryDate,
      new Date(),
      shelfLifeDays,
    );
    const consumed = new Map<string, Prisma.Decimal>();
    const items = [];
    for (const line of lines) {
      const stock = await outboundStock(
        this.host.core,
        tx,
        warehouseId,
        line.sku_id,
        deliveryDate,
        line.minimum_shelf_life_days ?? shelfLifeDays,
      );
      assertStockDelivery(stock);
      const { candidates, records, minimumExpiry } = stock;
      const shelfLifeExcluded = candidates.some(
        (inv) =>
          !outboundLotEligible(inv, minimumExpiry) &&
          inv.qty_on_hand.greaterThan(inv.qty_reserved),
      );
      records.sort(
        (a, b) =>
          (a.lot?.expiry_date?.getTime() ?? Number.MAX_SAFE_INTEGER) -
            (b.lot?.expiry_date?.getTime() ?? Number.MAX_SAFE_INTEGER) ||
          (a.lot?.first_received_at?.getTime() ?? a.created_at.getTime()) -
            (b.lot?.first_received_at?.getTime() ?? b.created_at.getTime()) ||
          (a.id < b.id ? -1 : 1),
      );
      let remaining = line.target_quantity;
      const allocations = [];
      for (const inv of records) {
        if (!remaining.greaterThan(0)) break;
        const available = Prisma.Decimal.max(
          0,
          inv.qty_on_hand
            .minus(inv.qty_reserved)
            .minus(consumed.get(inv.id.toString()) ?? 0),
        );
        const qty = Prisma.Decimal.min(available, remaining);
        if (!qty.greaterThan(0)) continue;
        consumed.set(
          inv.id.toString(),
          (consumed.get(inv.id.toString()) ?? decimal(0)).plus(qty),
        );
        remaining = remaining.minus(qty);
        allocations.push({
          inventoryId: Number(inv.id),
          locationId: Number(inv.location_id),
          locationCode: inv.location.code,
          locationPath: inv.location.full_path,
          lotId: inv.lot_id ? Number(inv.lot_id) : null,
          lotNo: inv.lot?.lot_no ?? null,
          expiryDate: inv.lot?.expiry_date ?? null,
          allocatedQuantity: number(qty),
          availableBefore: number(available),
        });
      }
      items.push({
        lineId: line.id ? Number(line.id) : null,
        skuId: Number(line.sku_id),
        requiredBaseQty: number(line.target_quantity),
        allocatedTotal: number(line.target_quantity.minus(remaining)),
        shortageQty: number(remaining),
        shortageReason: remaining.greaterThan(0)
          ? shelfLifeExcluded
            ? 'INSUFFICIENT_SHELF_LIFE'
            : 'INSUFFICIENT_STOCK'
          : null,
        allocations,
      });
    }
    return {
      warehouseId: Number(warehouseId),
      allocationStrategy: ALLOCATION_STRATEGY.FEFO,
      deliveryDate: deliveryDate ?? null,
      minimumExpiryDate: minimumExpiry,
      minimumShelfLifeDays: shelfLifeDays,
      hasShortage: items.some((item) => item.shortageQty > 0),
      items,
    };
  }

  async allocateOutboundFEFO(dto: AllocateOutboundDto) {
    if (!dto.orderNo) {
      if (!dto.items?.length)
        throw new BadRequestException(
          'Cần orderNo hoặc danh sách hàng để xem trước',
        );
      await this.host.core.warehouse(this.host.prisma, BigInt(dto.warehouseId));
      const lines = [];
      for (const item of dto.items)
        lines.push({
          sku_id: BigInt(item.skuId),
          target_quantity: await this.host.core.base(
            this.host.prisma,
            BigInt(item.skuId),
            item.quantity,
            item.uomId,
          ),
        });
      return this.host.plan(
        this.host.prisma,
        BigInt(dto.warehouseId),
        lines,
        dto.deliveryDate ? new Date(dto.deliveryDate) : null,
        dto.minimumShelfLifeDays,
      );
    }
    return this.host.core.write(dto.warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      if (
        dto.deliveryDate &&
        (!order.delivery_date ||
          new Date(dto.deliveryDate).getTime() !==
            order.delivery_date.getTime())
      )
        throw new BadRequestException('Ngày giao phải khớp đơn đã lưu');
      assertState(order.status, [
        STATUS.DRAFT,
        STATUS.ALLOCATED,
        STATUS.SHORTAGE,
      ]);
      await invalidateAssignment(tx, REFERENCE_TYPE.OUTBOUND, order.id, actor);
      if (
        dto.items &&
        JSON.stringify(
          dto.items.map((i) => [i.skuId, i.quantity, i.uomId ?? null]),
        ) !==
          JSON.stringify(
            order.items.map((l) => [
              Number(l.sku_id),
              number(l.requested_quantity),
              l.uom_id ? Number(l.uom_id) : null,
            ]),
          )
      )
        throw new BadRequestException('Danh sách hàng không khớp đơn đã lưu');
      await this.host.assertAllocationLots(
        tx,
        order,
        order.items.flatMap(live).filter((a) => a.status === STATUS.RESERVED),
      );
      await tx.outbound_allocations.updateMany({
        where: { line: { order_id: order.id }, status: STATUS.PLANNED },
        data: { status: STATUS.RELEASED },
      });
      const outstanding = order.items.map((line) => ({
        id: line.id,
        sku_id: line.sku_id,
        minimum_shelf_life_days: line.minimum_shelf_life_days,
        target_quantity: line.target_quantity.minus(
          sum(
            live(line)
              .filter((a) => a.status === STATUS.RESERVED)
              .map((a) => a.quantity),
          ),
        ),
      }));
      const plan = await this.host.plan(
        tx,
        order.warehouse_id,
        outstanding,
        order.delivery_date,
        order.minimum_shelf_life_days,
      );
      for (const line of plan.items)
        for (const allocation of line.allocations) {
          const saved = await tx.outbound_allocations.create({
            data: {
              line_id: BigInt(line.lineId),
              inventory_id: BigInt(allocation.inventoryId),
              quantity: decimal(allocation.allocatedQuantity),
            },
          });
          Object.assign(allocation, { allocationId: Number(saved.id) });
        }
      // The reservation payload includes both retained holds and the new plan.
      for (const item of plan.items) {
        const sourceLine = order.items.find(
          (line) => Number(line.id) === item.lineId,
        )!;
        const held = live(sourceLine).filter(
          (a) => a.status === STATUS.RESERVED,
        );
        item.requiredBaseQty = number(sourceLine.target_quantity);
        item.allocatedTotal = number(
          decimal(item.allocatedTotal).plus(sum(held.map((a) => a.quantity))),
        );
        item.allocations.unshift(
          ...held.map((a) => ({
            inventoryId: Number(a.inventory_id),
            allocationId: Number(a.id),
            locationId: Number(a.inventory.location_id),
            locationCode: a.inventory.location.code,
            locationPath: a.inventory.location.full_path,
            lotId: a.inventory.lot_id ? Number(a.inventory.lot_id) : null,
            lotNo: a.inventory.lot?.lot_no ?? null,
            expiryDate: a.inventory.lot?.expiry_date ?? null,
            allocatedQuantity: number(a.quantity),
            availableBefore: 0,
          })),
        );
      }
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: {
          status: plan.hasShortage ? STATUS.SHORTAGE : STATUS.ALLOCATED,
          updated_by: actor,
        },
      });
      return { orderId: Number(order.id), orderNo: order.order_no, ...plan };
    });
  }

  async reserveOutbound(dto: ReserveOutboundDto) {
    return this.host.core.write(dto.warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      assertState(order.status, [
        STATUS.ALLOCATED,
        STATUS.SHORTAGE,
        STATUS.RESERVED,
      ]);
      const planned = order.items.flatMap(live);
      if (!planned.length)
        throw new BadRequestException('Chưa có hàng được phân bổ');
      const expected = new Map<string, Prisma.Decimal>();
      const supplied = new Map<string, Prisma.Decimal>();
      for (const allocation of planned)
        expected.set(
          allocation.inventory_id.toString(),
          (expected.get(allocation.inventory_id.toString()) ?? decimal(0)).plus(
            allocation.quantity,
          ),
        );
      for (const allocation of dto.allocations)
        supplied.set(
          String(allocation.inventoryId),
          (supplied.get(String(allocation.inventoryId)) ?? decimal(0)).plus(
            positive(allocation.quantity),
          ),
        );
      if (
        expected.size !== supplied.size ||
        [...expected].some(([id, qty]) => !qty.equals(supplied.get(id) ?? -1))
      )
        throw new BadRequestException(
          'Giữ hàng phải khớp phân bổ đã lưu của đơn',
        );
      await this.host.assertAllocationLots(tx, order, planned);
      if (planned.every((a) => a.reservation_id))
        return { ...this.host.view(order), replayed: true };
      const ref = await this.host.core.types(
        tx,
        REFERENCE_TYPE.OUTBOUND,
        actor,
      );
      for (const allocation of planned.filter((a) => !a.reservation_id)) {
        const inv = await this.host.core.lockInventory(
          tx,
          allocation.inventory_id,
        );
        if (
          inv.warehouse_id !== order.warehouse_id ||
          !this.host.core.eligible(inv)
        )
          throw new BadRequestException(
            'Phân bổ không còn hợp lệ; phân bổ lại',
          );
        assertOutboundLot(
          inv,
          minimumOutboundExpiry(
            order.delivery_date,
            new Date(),
            allocationShelfLife(order, allocation.line_id),
          ),
        );
        await this.host.core.reserveBalance(tx, inv.id, allocation.quantity);
        const reservation = await tx.inventory_reservations.create({
          data: {
            inventory_id: inv.id,
            reference_type_id: ref,
            reference_id: order.order_no,
            quantity: allocation.quantity,
            created_by: actor,
            updated_by: actor,
          },
        });
        await tx.outbound_allocations.update({
          where: { id: allocation.id },
          data: { reservation_id: reservation.id, status: STATUS.RESERVED },
        });
      }
      const missing = order.items.some((line) =>
        sum(live(line).map((a) => a.quantity)).lessThan(line.target_quantity),
      );
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: {
          status: missing ? STATUS.SHORTAGE : STATUS.RESERVED,
          updated_by: actor,
        },
      });
      return this.host.view(
        await this.host.order(tx, dto.warehouseId, dto.orderNo),
      );
    });
  }

  async assertAllocationLots(
    tx: Tx,
    order: Order,
    allocations: OrderLine['allocations'],
    staged = false,
  ) {
    minimumOutboundExpiry(
      order.delivery_date,
      new Date(),
      order.minimum_shelf_life_days,
    );
    const ids = [
      ...new Set(
        allocations.map((a) =>
          staged ? a.staging_inventory_id : a.inventory_id,
        ),
      ),
    ]
      .filter((id): id is bigint => id !== null)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    if (staged && allocations.some((a) => !a.staging_inventory_id))
      throw new ConflictException('Phân bổ chưa có tồn tại staging');
    for (const id of ids) {
      const stock = await this.host.core.lockInventory(tx, id);
      if (stock.warehouse_id !== order.warehouse_id)
        throw new BadRequestException('Phân bổ không thuộc kho của đơn');
      if (!staged && !this.host.core.eligible(stock))
        throw new ConflictException(
          'Vị trí/lô giữ hàng không còn hợp lệ; giải phóng và phân bổ lại',
        );
      const related = allocations.filter(
        (a) => (staged ? a.staging_inventory_id : a.inventory_id) === id,
      );
      const days = related.length
        ? Math.max(...related.map((a) => allocationShelfLife(order, a.line_id)))
        : order.minimum_shelf_life_days;
      assertOutboundLot(
        stock,
        minimumOutboundExpiry(order.delivery_date, new Date(), days),
      );
    }
  }

  async releaseAllocation(
    tx: Tx,
    allocation: OrderLine['allocations'][number],
    actor: bigint,
  ) {
    if (
      allocation.reservation_id &&
      allocation.reservation?.status === STATUS.ACTIVE
    ) {
      await this.host.core.reserveBalance(
        tx,
        allocation.inventory_id,
        allocation.reservation.quantity.negated(),
      );
      await tx.inventory_reservations.update({
        where: { id: allocation.reservation_id },
        data: {
          status: STATUS.RELEASED,
          released_at: new Date(),
          updated_by: actor,
        },
      });
    }
    await tx.outbound_allocations.update({
      where: { id: allocation.id },
      data: { status: STATUS.RELEASED },
    });
  }

  async releaseReservations(
    id: number,
    warehouseId: number,
    reservationId?: number,
  ) {
    return this.host.core.write(warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, warehouseId, undefined, id);
      assertState(order.status, [
        STATUS.DRAFT,
        STATUS.ALLOCATED,
        STATUS.SHORTAGE,
        STATUS.RESERVED,
      ]);
      if (
        order.items.some((l) =>
          l.allocations.some((a) => a.picked_quantity.greaterThan(0)),
        )
      )
        throw new ConflictException('Không giải phóng hàng đã soạn');
      let matches = 0;
      for (const line of order.items)
        for (const allocation of live(line))
          if (
            !reservationId ||
            allocation.reservation_id === BigInt(reservationId)
          ) {
            await this.host.releaseAllocation(tx, allocation, actor);
            matches++;
          }
      if (reservationId && !matches)
        throw new NotFoundException('Giữ hàng không thuộc đơn');
      await invalidateAssignment(tx, REFERENCE_TYPE.OUTBOUND, order.id, actor);
      if (order.pick_task)
        await tx.pick_tasks.update({
          where: { id: order.pick_task.id },
          data: { status: STATUS.CANCELLED, updated_by: actor },
        });
      const updated = await this.host.order(tx, warehouseId, undefined, id);
      const stillHeld = updated.items.some((l) =>
        live(l).some((a) => a.status === STATUS.RESERVED),
      );
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: {
          status: stillHeld ? STATUS.SHORTAGE : STATUS.DRAFT,
          updated_by: actor,
        },
      });
      return this.host.view(
        await this.host.order(tx, warehouseId, undefined, id),
      );
    });
  }
}
