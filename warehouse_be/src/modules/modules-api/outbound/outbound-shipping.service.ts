import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import {
  LOCATION_PURPOSE,
  REFERENCE_TYPE,
  STATUS,
} from '../../../common/constant';
import { identifier } from '../../../common/validation/numeric-contract';
import { assertAssignment } from '../operations/operation-assignment.service';
import {
  OperationsCoreService,
  assertState,
  decimal,
  positive,
} from '../operations/operations-core.service';
import {
  DispatchHistoryQueryDto,
  DispatchOutboundDto,
} from './dto/dispatch-outbound.dto';
import { ShipOutboundDto } from './dto/ship-outbound.dto';
import type { OutboundService } from './outbound.service';

type Host = Pick<OutboundService, 'order' | 'view' | 'assertAllocationLots'>;
const live = (line: Awaited<ReturnType<Host['order']>>['items'][number]) =>
  line.allocations.filter(
    (allocation) => allocation.status !== STATUS.RELEASED,
  );

export class OutboundShippingService {
  constructor(
    private readonly core: OperationsCoreService,
    private readonly host: Host,
  ) {}

  async dispatch(dto: DispatchOutboundDto) {
    const packageIds = dto.packageIds
      .map((id) => identifier(id))
      .sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
    if (new Set(packageIds).size !== packageIds.length)
      throw new BadRequestException('Không được lặp kiện');
    const payload = {
      packageIds,
      carrierName: dto.carrierName.trim(),
      trackingNumber: dto.trackingNumber?.trim() || null,
      note: dto.note?.trim() || null,
    };
    if (!payload.carrierName)
      throw new BadRequestException('Cần nhà vận chuyển');
    const requestKey = dto.requestId.trim();
    if (!requestKey) throw new BadRequestException('Cần requestId ổn định');
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');
    return this.core.write(
      BigInt(identifier(dto.warehouseId)),
      async (tx, actor) => {
        const order = await this.host.order(
          tx,
          BigInt(dto.warehouseId),
          dto.orderNo,
        );
        await assertAssignment(
          tx,
          REFERENCE_TYPE.OUTBOUND,
          order.id,
          actor,
          true,
          false,
        );
        const existing = await tx.outbound_dispatches.findUnique({
          where: {
            order_id_request_key: {
              order_id: order.id,
              request_key: requestKey,
            },
          },
          include: { packages: true },
        });
        if (existing) {
          if (existing.fingerprint !== fingerprint)
            throw new ConflictException('requestId đã dùng với nội dung khác');
          return {
            order: this.host.view(order),
            dispatch: this.dispatchView(existing),
            replayed: true,
          };
        }
        assertState(order.status, [STATUS.PACKED, STATUS.PARTIALLY_SHIPPED]);
        const packages = packageIds.map((id) =>
          order.packages.find((pack) => pack.id === BigInt(id)),
        );
        if (
          !packages.length ||
          packages.some(
            (pack) =>
              !pack || pack.status !== STATUS.PACKED || !pack.items.length,
          )
        )
          throw new ConflictException(
            'Chỉ xuất các kiện đã xác nhận, chưa xuất và thuộc đơn',
          );
        if (
          order.items.some(
            (line) =>
              line.sku.is_catch_weight &&
              line.target_quantity.isPositive() &&
              line.actual_quantity === null,
          )
        )
          throw new ConflictException('Cần cân thực tế trước khi xuất');
        const allocations = order.items.flatMap(live);
        const selected = new Map<string, Prisma.Decimal>();
        for (const pack of packages)
          for (const item of pack!.items) {
            const key = item.allocation_id.toString();
            selected.set(
              key,
              (selected.get(key) ?? decimal(0)).plus(positive(item.quantity)),
            );
          }
        const selectedAllocations = allocations.filter((allocation) =>
          selected.has(allocation.id.toString()),
        );
        if (selectedAllocations.length !== selected.size)
          throw new ConflictException('Phân bổ kiện không còn hợp lệ');
        await this.host.assertAllocationLots(
          tx,
          order,
          selectedAllocations,
          true,
        );
        const dispatch = await tx.outbound_dispatches.create({
          data: {
            order_id: order.id,
            request_key: requestKey,
            fingerprint,
            carrier_name: payload.carrierName,
            tracking_number: payload.trackingNumber,
            note: payload.note,
            created_by: actor,
          },
        });
        for (const allocation of selectedAllocations) {
          const amount = selected.get(allocation.id.toString())!;
          if (
            !allocation.staging_inventory_id ||
            !allocation.staging_reservation_id ||
            amount.greaterThan(
              allocation.packed_quantity.minus(allocation.shipped_quantity),
            )
          )
            throw new ConflictException(
              'Xuất vượt số lượng đã đóng gói còn lại',
            );
          const staged = await this.core.lockInventory(
            tx,
            allocation.staging_inventory_id,
          );
          const location = await this.core.location(
            tx,
            staged.location_id,
            order.warehouse_id,
            LOCATION_PURPOSE.STAGING,
          );
          const reservation = await tx.inventory_reservations.findUniqueOrThrow(
            { where: { id: allocation.staging_reservation_id } },
          );
          const remaining = allocation.quantity.minus(
            allocation.shipped_quantity,
          );
          if (
            reservation.status !== STATUS.ACTIVE ||
            !reservation.quantity.equals(remaining) ||
            amount.greaterThan(remaining)
          )
            throw new ConflictException(
              'Giữ hàng staging không khớp lượng chưa xuất',
            );
          await this.core.reserveBalance(tx, staged.id, amount.negated());
          await tx.inventory_reservations.update({
            where: { id: reservation.id },
            data: {
              quantity: remaining.equals(amount)
                ? remaining
                : remaining.minus(amount),
              status: remaining.equals(amount)
                ? STATUS.COMPLETED
                : STATUS.ACTIVE,
              released_at: remaining.equals(amount) ? new Date() : null,
              updated_by: actor,
            },
          });
          await this.core.move(
            tx,
            actor,
            {
              warehouseId: order.warehouse_id,
              code: REFERENCE_TYPE.OUTBOUND,
              no: order.order_no,
              lineId: allocation.line_id.toString(),
            },
            location.id,
            null,
            staged.sku_id,
            staged.lot_id,
            amount,
            `DISPATCH:${dispatch.id}:${allocation.id}`,
          );
          const shipped = allocation.shipped_quantity.plus(amount);
          await tx.outbound_allocations.update({
            where: { id: allocation.id },
            data: {
              shipped_quantity: shipped,
              status: shipped.equals(allocation.quantity)
                ? STATUS.SHIPPED
                : STATUS.PACKED,
            },
          });
        }
        for (const pack of packages) {
          await tx.outbound_dispatch_packages.create({
            data: {
              dispatch_id: dispatch.id,
              package_id: pack!.id,
              package_no: pack!.package_no,
              weight: pack!.weight,
              contents: pack!.items.map((item) => {
                const allocation = allocations.find(
                  (row) => row.id === item.allocation_id,
                )!;
                return {
                  allocationId: item.allocation_id.toString(),
                  skuId: allocation.inventory.sku_id.toString(),
                  lotId: allocation.inventory.lot_id?.toString() ?? null,
                  quantity: item.quantity.toString(),
                  stagingLocationId:
                    allocation.staging_inventory!.location_id.toString(),
                };
              }),
            },
          });
          await tx.outbound_packages.update({
            where: { id: pack!.id },
            data: { status: STATUS.SHIPPED, updated_by: actor },
          });
        }
        const current = await this.host.order(
          tx,
          order.warehouse_id,
          order.order_no,
        );
        const complete = current.items
          .flatMap(live)
          .every((allocation) =>
            allocation.shipped_quantity.equals(allocation.quantity),
          );
        await tx.outbound_orders.update({
          where: { id: order.id },
          data: {
            status: complete ? STATUS.SHIPPED : STATUS.PARTIALLY_SHIPPED,
            carrier_name: payload.carrierName,
            tracking_number: payload.trackingNumber,
            updated_by: actor,
          },
        });
        const saved = await tx.outbound_dispatches.findUniqueOrThrow({
          where: { id: dispatch.id },
          include: { packages: true },
        });
        return {
          order: this.host.view(
            await this.host.order(tx, order.warehouse_id, order.order_no),
          ),
          dispatch: this.dispatchView(saved),
          replayed: false,
        };
      },
    );
  }

  private dispatchView(
    row: Prisma.outbound_dispatchesGetPayload<{ include: { packages: true } }>,
  ) {
    return {
      id: row.id.toString(),
      orderId: row.order_id.toString(),
      requestId: row.request_key,
      carrierName: row.carrier_name,
      trackingNumber: row.tracking_number,
      note: row.note,
      createdAt: row.created_at,
      createdBy: row.created_by.toString(),
      packages: [...row.packages]
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map((pack) => ({
          packageId: pack.package_id.toString(),
          packageNo: pack.package_no,
          weight: pack.weight?.toString() ?? null,
          contents: pack.contents,
        })),
    };
  }

  async history(id: string, query: DispatchHistoryQueryDto) {
    const orderId = BigInt(identifier(id));
    const warehouseId = BigInt(identifier(query.warehouseId));
    this.core.scope(warehouseId);
    const order = await this.core.prisma.outbound_orders.findFirst({
      where: { id: orderId, warehouse_id: warehouseId },
    });
    if (!order) throw new NotFoundException('Đơn xuất không tồn tại trong kho');
    const where = { order_id: orderId };
    const [items, total] = await Promise.all([
      this.core.prisma.outbound_dispatches.findMany({
        where,
        include: { packages: true },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        take: query.pageSize,
        skip: (query.page - 1) * query.pageSize,
      }),
      this.core.prisma.outbound_dispatches.count({ where }),
    ]);
    return {
      items: items.map((row) => this.dispatchView(row)),
      pagination: {
        total,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async shipOutbound(dto: ShipOutboundDto) {
    return this.core.write(dto.warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      await assertAssignment(
        tx,
        REFERENCE_TYPE.OUTBOUND,
        order.id,
        actor,
        true,
        false, // Shipping is performed by the SHIP role after the picking assignment is approved.
      );
      const staging = await this.core.location(
        tx,
        BigInt(dto.stagingLocationId),
        order.warehouse_id,
        LOCATION_PURPOSE.STAGING,
      );
      const allocations = order.items.flatMap(live);
      const expected = new Map<string, Prisma.Decimal>();
      for (const alloc of allocations) {
        if (
          !alloc.staging_inventory ||
          alloc.staging_inventory.location_id !== staging.id
        )
          throw new BadRequestException(
            'Đơn chưa nằm đầy đủ tại staging đã chọn',
          );
        const key = `${alloc.inventory.sku_id}:${alloc.inventory.lot_id ?? ''}`;
        expected.set(
          key,
          (expected.get(key) ?? decimal(0)).plus(alloc.quantity),
        );
      }
      const provided = new Map<string, Prisma.Decimal>();
      for (const item of dto.items) {
        let key = `${item.skuId}:${item.lotId ?? ''}`;
        if (!item.lotId) {
          const matches = [...expected.keys()].filter((k) =>
            k.startsWith(`${item.skuId}:`),
          );
          if (matches.length !== 1)
            throw new BadRequestException('Cần lotId cho SKU có nhiều lô');
          key = matches[0];
        }
        provided.set(
          key,
          (provided.get(key) ?? decimal(0)).plus(positive(item.quantity)),
        );
      }
      if (
        expected.size !== provided.size ||
        [...expected].some(([key, qty]) => !qty.equals(provided.get(key) ?? -1))
      )
        throw new BadRequestException(
          'Hàng bàn giao phải khớp hàng đóng gói của đơn',
        );
      if (order.status === STATUS.SHIPPED) {
        if (
          order.carrier_name !== dto.carrierName ||
          order.tracking_number !== (dto.trackingNumber ?? null)
        )
          throw new ConflictException('Đơn đã bàn giao với thông tin khác');
        return { ...this.host.view(order), replayed: true };
      }
      assertState(order.status, [STATUS.PACKED]);
      if (
        order.items.some(
          (l) =>
            l.sku.is_catch_weight &&
            l.target_quantity.greaterThan(0) &&
            l.actual_quantity == null,
        )
      )
        throw new ConflictException('Cần xác nhận cân thực tế trước khi xuất');
      await this.host.assertAllocationLots(tx, order, allocations, true);
      if (
        !allocations.length ||
        allocations.some((a) => !a.packed_quantity.equals(a.quantity))
      )
        throw new ConflictException('Đơn chưa đóng gói đầy đủ');
      for (const allocation of allocations) {
        const staged = await this.core.lockInventory(
          tx,
          allocation.staging_inventory_id,
        );
        await this.core.reserveBalance(
          tx,
          staged.id,
          allocation.quantity.negated(),
        );
        const reservation = await tx.inventory_reservations.findUniqueOrThrow({
          where: { id: allocation.staging_reservation_id },
        });
        if (
          reservation.status !== STATUS.ACTIVE ||
          !reservation.quantity.equals(allocation.quantity)
        )
          throw new ConflictException('Giữ hàng staging không khớp');
        await tx.inventory_reservations.update({
          where: { id: reservation.id },
          data: {
            status: STATUS.COMPLETED,
            released_at: new Date(),
            updated_by: actor,
          },
        });
        await this.core.move(
          tx,
          actor,
          {
            warehouseId: order.warehouse_id,
            code: REFERENCE_TYPE.OUTBOUND,
            no: order.order_no,
            lineId: allocation.line_id.toString(),
          },
          staging.id,
          null,
          staged.sku_id,
          staged.lot_id,
          allocation.quantity,
          `SHIP:${order.id}:${allocation.id}`,
        );
        await tx.outbound_allocations.update({
          where: { id: allocation.id },
          data: {
            shipped_quantity: allocation.quantity,
            status: STATUS.SHIPPED,
          },
        });
      }
      await tx.outbound_packages.updateMany({
        where: { order_id: order.id, status: STATUS.PACKED },
        data: { status: STATUS.SHIPPED, updated_by: actor },
      });
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: {
          status: STATUS.SHIPPED,
          carrier_name: dto.carrierName,
          tracking_number: dto.trackingNumber ?? null,
          updated_by: actor,
        },
      });
      return this.host.view(
        await this.host.order(tx, dto.warehouseId, dto.orderNo),
      );
    });
  }
}
