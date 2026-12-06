import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { STATUS } from '../../../common/constant';
import {
  assertState,
  positive,
  sum,
} from '../operations/operations-core.service';
import { PackOutboundDto } from './dto/pack-outbound.dto';
import { live } from './outbound-order';
import type { OutboundService } from './outbound.service';

export class OutboundPackingService {
  constructor(private readonly host: OutboundService) {}

  async pack(dto: PackOutboundDto) {
    return this.host.core.write(dto.warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      assertState(order.status, [STATUS.STAGED, STATUS.PACKING]);
      if (
        order.items.some(
          (l) =>
            l.sku.is_catch_weight &&
            l.target_quantity.greaterThan(0) &&
            l.actual_quantity == null,
        )
      )
        throw new ConflictException('Cần cân thực tế trước khi đóng gói');
      const allocations = order.items.flatMap(live);
      await this.host.assertAllocationLots(tx, order, allocations, true);
      const seen = new Set<number>();
      if (!dto.items.length)
        throw new BadRequestException('Kiện phải có ít nhất một mặt hàng');
      for (const item of dto.items) {
        const allocation = allocations.find(
          (a) => a.id === BigInt(item.allocationId),
        );
        if (!allocation || seen.has(item.allocationId))
          throw new BadRequestException('Phân bổ không thuộc đơn hoặc bị lặp');
        seen.add(item.allocationId);
        const draftQty = sum(
          order.packages
            .filter((p) => p.status === STATUS.DRAFT)
            .flatMap((p) => p.items)
            .filter((i) => i.allocation_id === allocation.id)
            .map((i) => i.quantity),
        );
        if (
          positive(item.quantity).greaterThan(
            allocation.picked_quantity
              .minus(allocation.packed_quantity)
              .minus(draftQty),
          )
        )
          throw new ConflictException(
            'Đóng gói vượt hàng đã soạn chưa đóng gói',
          );
      }
      const pack = await tx.outbound_packages.create({
        data: {
          package_no: dto.packageNo || `PKG-${randomUUID()}`,
          order_id: order.id,
          weight: dto.weight,
          label: dto.label,
          created_by: actor,
          updated_by: actor,
          items: {
            create: dto.items.map((i) => ({
              allocation_id: BigInt(i.allocationId),
              quantity: i.quantity,
            })),
          },
        },
        include: { items: true },
      });
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: { status: STATUS.PACKING, updated_by: actor },
      });
      return pack;
    });
  }

  async confirmPack(id: number, warehouseId: number) {
    return this.host.core.write(warehouseId, async (tx, actor) => {
      const pack = await tx.outbound_packages.findFirst({
        where: { id: BigInt(id), order: { warehouse_id: BigInt(warehouseId) } },
        include: { items: true, order: true },
      });
      if (!pack) throw new NotFoundException('Kiện không thuộc kho');
      if (pack.status === STATUS.PACKED)
        return {
          ...this.host.view(
            await this.host.order(tx, warehouseId, pack.order.order_no),
          ),
          replayed: true,
        };
      assertState(pack.status, [STATUS.DRAFT]);
      assertState(pack.order.status, [STATUS.STAGED, STATUS.PACKING]);
      const currentOrder = await this.host.order(
        tx,
        warehouseId,
        pack.order.order_no,
      );
      if (
        currentOrder.items.some(
          (l) =>
            l.sku.is_catch_weight &&
            l.target_quantity.greaterThan(0) &&
            l.actual_quantity == null,
        )
      )
        throw new ConflictException(
          'Cần cân thực tế trước khi xác nhận đóng gói',
        );
      await this.host.assertAllocationLots(
        tx,
        currentOrder,
        currentOrder.items.flatMap(live),
        true,
      );
      for (const item of pack.items) {
        const alloc = await tx.outbound_allocations.findUniqueOrThrow({
          where: { id: item.allocation_id },
        });
        if (
          alloc.packed_quantity
            .plus(item.quantity)
            .greaterThan(alloc.picked_quantity)
        )
          throw new ConflictException('Số lượng đóng gói không hợp lệ');
        await tx.outbound_allocations.update({
          where: { id: alloc.id },
          data: {
            packed_quantity: { increment: item.quantity },
            status: alloc.packed_quantity
              .plus(item.quantity)
              .equals(alloc.quantity)
              ? STATUS.PACKED
              : STATUS.PICKED,
          },
        });
      }
      await tx.outbound_packages.update({
        where: { id: pack.id },
        data: { status: STATUS.PACKED, updated_by: actor },
      });
      const order = await this.host.order(tx, warehouseId, pack.order.order_no);
      const done = order.items
        .flatMap(live)
        .every((a) => a.packed_quantity.equals(a.quantity));
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: {
          status: done ? STATUS.PACKED : STATUS.PACKING,
          updated_by: actor,
        },
      });
      return this.host.view(
        await this.host.order(tx, warehouseId, pack.order.order_no),
      );
    });
  }

  async cancelPack(id: number, warehouseId: number) {
    return this.host.core.write(warehouseId, async (tx, actor) => {
      const pack = await tx.outbound_packages.findFirst({
        where: { id: BigInt(id), order: { warehouse_id: BigInt(warehouseId) } },
      });
      if (!pack) throw new NotFoundException('Kiện không thuộc kho');
      assertState(pack.status, [STATUS.DRAFT]);
      return tx.outbound_packages.update({
        where: { id: pack.id },
        data: { status: STATUS.CANCELLED, updated_by: actor },
        include: { items: true },
      });
    });
  }
}
