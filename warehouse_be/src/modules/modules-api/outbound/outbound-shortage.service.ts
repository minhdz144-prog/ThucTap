import {
  assertSubstitutionManager,
  substitutionTerms,
  recordSubstitution,
} from './outbound-substitution';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import {
  HASH_ALGORITHM,
  HASH_ENCODING,
  REFERENCE_TYPE,
  STATUS,
  ShortageAction,
} from '../../../common/constant';
import {
  assertOutboundLot,
  minimumOutboundExpiry,
} from '../operations/lot-policy';
import {
  assertAssignment,
  invalidateAssignment,
} from '../operations/operation-assignment.service';
import {
  Tx,
  assertState,
  decimal,
  json,
  number,
  positive,
  sum,
} from '../operations/operations-core.service';
import { assertPickingLocationsAvailable } from '../operations/picking-location-access';
import { HandleShortageDto } from './dto/handle-shortage.dto';
import { Order, live } from './outbound-order';
import { baseUnitPrice } from './outbound-quantities';
import type { OutboundService } from './outbound.service';

export class OutboundShortageService {
  constructor(private readonly host: OutboundService) {}

  selectLine(order: Order, skuId: number, lineId?: number) {
    const lines = order.items.filter(
      (l) => l.sku_id === BigInt(skuId) && (!lineId || l.id === BigInt(lineId)),
    );
    if (lines.length !== 1)
      throw new BadRequestException(
        'Cần lineId hợp lệ; SKU có thể xuất hiện trên nhiều dòng',
      );
    return lines[0];
  }

  async handleShortage(dto: HandleShortageDto) {
    return this.host.core.write(dto.warehouseId, async (tx, actor) => {
      let order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      const fingerprint = createHash(HASH_ALGORITHM)
        .update(
          JSON.stringify({
            warehouseId: dto.warehouseId,
            orderNo: dto.orderNo,
            lineId: dto.lineId,
            skuId: dto.skuId,
            action: dto.action,
            missingQuantity: dto.missingQuantity,
            substituteSkuId: dto.substituteSkuId,
            equivalentFactor: dto.equivalentFactor,
            customerConfirmation: dto.customerConfirmation,
            customerConfirmedAt: dto.customerConfirmedAt,
            substitutionReason: dto.substitutionReason,
            note: dto.note,
          }),
        )
        .digest(HASH_ENCODING);
      if (dto.requestKey) {
        const previous = await tx.outbound_shortage_actions.findUnique({
          where: { request_key: dto.requestKey },
          include: { line: true },
        });
        if (previous) {
          if (
            previous.fingerprint !== fingerprint ||
            previous.line.order_id !== order.id
          )
            throw new ConflictException('requestKey đã dùng với dữ liệu khác');
          return { ...(previous.result as object), replayed: true };
        }
      }
      if (order.status === STATUS.PICKING && !dto.requestKey?.trim())
        throw new BadRequestException(
          'Báo thiếu khi soạn cần requestKey ổn định',
        );
      assertState(order.status, [
        STATUS.DRAFT,
        STATUS.ALLOCATED,
        STATUS.SHORTAGE,
        STATUS.RESERVED,
        STATUS.PICKING,
      ]);
      if (order.status === STATUS.PICKING)
        return this.host.handlePickingShortage(
          tx,
          actor,
          order,
          dto,
          fingerprint,
        );
      if (order.pick_task?.status === STATUS.REQUESTED)
        throw new ConflictException(
          'Giải phóng lệnh lấy hàng trước khi đổi phương án',
        );
      const line = this.host.selectLine(order, dto.skuId, dto.lineId);
      await this.host.assertAllocationLots(
        tx,
        order,
        order.items.flatMap(live).filter((a) => a.status === STATUS.RESERVED),
      );
      const unheld = line.allocations.filter(
        (a) => a.status === STATUS.PLANNED,
      );
      // Keep committed reservations; discard previews and calculate missing from current stock.
      await tx.outbound_allocations.updateMany({
        where: { id: { in: unheld.map((a) => a.id) } },
        data: { status: STATUS.RELEASED },
      });
      const outstandingBefore = order.items.map((l) => ({
        id: l.id,
        sku_id: l.sku_id,
        minimum_shelf_life_days: l.minimum_shelf_life_days,
        target_quantity: l.target_quantity.minus(
          sum(
            l.allocations
              .filter((a) => a.status === STATUS.RESERVED)
              .map((a) => a.quantity),
          ),
        ),
      }));
      const plan = await this.host.plan(
        tx,
        order.warehouse_id,
        outstandingBefore,
        order.delivery_date,
        order.minimum_shelf_life_days,
      );
      const shortage = decimal(
        plan.items.find((item) => item.lineId === Number(line.id))!.shortageQty,
      );
      if (!shortage.greaterThan(0))
        throw new ConflictException('Dòng hàng hiện không thiếu tồn');
      const fulfilled = line.target_quantity.minus(shortage);
      let result: {
        orderNo: string;
        lineId: number;
        action: ShortageAction;
        fulfilledQuantity: number;
        shortageQuantity: number;
        note: string | null;
        substituteSkuId?: number;
        substituteLineId?: number;
        backorderId?: number;
        backorderNo?: string;
      } = {
        orderNo: order.order_no,
        lineId: Number(line.id),
        action: dto.action,
        fulfilledQuantity: number(fulfilled),
        shortageQuantity: number(shortage),
        note: dto.note ?? null,
      };
      if (dto.action === ShortageAction.SUBSTITUTION) {
        if (!dto.substituteSkuId || dto.substituteSkuId === dto.skuId)
          throw new BadRequestException('Cần SKU thay thế khác SKU gốc');
        await assertSubstitutionManager(tx, actor, order.warehouse_id);
        const terms = substitutionTerms(dto, line, shortage);
        await this.host.core.sku(tx, BigInt(dto.substituteSkuId));
        const replacement = await this.host.plan(
          tx,
          order.warehouse_id,
          [
            {
              sku_id: BigInt(dto.substituteSkuId),
              target_quantity: terms.replacementQuantity,
              minimum_shelf_life_days: line.minimum_shelf_life_days,
            },
          ],
          order.delivery_date,
          order.minimum_shelf_life_days,
        );
        if (replacement.hasShortage)
          throw new ConflictException('SKU thay thế không đủ tồn');
        // Substitution quantities use the original base unit; require compatible base dimensions.
        const units = await tx.sku_uoms.findMany({
          where: {
            sku_id: { in: [line.sku_id, BigInt(dto.substituteSkuId)] },
            is_base: true,
            is_active: true,
          },
        });
        if (units.length !== 2)
          throw new BadRequestException(
            'Hai SKU phải có đơn vị chuẩn đang hoạt động',
          );
        const substitute = await tx.outbound_order_lines.create({
          data: {
            order_id: order.id,
            sku_id: BigInt(dto.substituteSkuId),
            minimum_shelf_life_days: line.minimum_shelf_life_days,
            requested_quantity: terms.replacementQuantity,
            base_quantity: terms.replacementQuantity,
            target_quantity: terms.replacementQuantity,
            unit_price: terms.replacementUnitPrice,
          },
        });
        result = {
          ...result,
          substituteSkuId: dto.substituteSkuId,
          substituteLineId: Number(substitute.id),
        };
        Object.assign(result, {
          substitutionAgreement: await recordSubstitution(
            tx,
            actor,
            order.id,
            line.id,
            substitute.id,
            shortage,
            terms,
          ),
        });
      } else if (dto.action === ShortageAction.BACKORDER) {
        const backorder = await tx.outbound_orders.create({
          data: {
            order_no: `BO-${randomUUID()}`,
            parent_order_id: order.id,
            warehouse_id: order.warehouse_id,
            customer_name: order.customer_name,
            customer_phone: order.customer_phone,
            shipping_address: order.shipping_address,
            minimum_shelf_life_days: order.minimum_shelf_life_days,
            delivery_date: order.delivery_date,
            note: dto.note,
            created_by: actor,
            updated_by: actor,
            items: {
              create: {
                sku_id: line.sku_id,
                minimum_shelf_life_days: line.minimum_shelf_life_days,
                requested_quantity: shortage,
                base_quantity: shortage,
                target_quantity: shortage,
                unit_price: baseUnitPrice(line),
              },
            },
          },
        });
        result = {
          ...result,
          backorderId: Number(backorder.id),
          backorderNo: backorder.order_no,
        };
      } else if (dto.action !== ShortageAction.SHORT_SHIP)
        throw new BadRequestException('Phương án không hợp lệ');
      await tx.outbound_order_lines.update({
        where: { id: line.id },
        data: {
          target_quantity: fulfilled,
          cancelled_quantity: { increment: shortage },
        },
      });
      await tx.outbound_shortage_actions.create({
        data: {
          request_key: dto.requestKey,
          fingerprint,
          line_id: line.id,
          action: dto.action,
          quantity: shortage,
          result: json(result),
          created_by: actor,
        },
      });
      // Rebuild every unreserved preview as one plan, so repeated SKUs share stock.
      order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      await tx.outbound_allocations.updateMany({
        where: { line: { order_id: order.id }, status: STATUS.PLANNED },
        data: { status: STATUS.RELEASED },
      });
      const outstanding = order.items.map((l) => ({
        id: l.id,
        sku_id: l.sku_id,
        minimum_shelf_life_days: l.minimum_shelf_life_days,
        target_quantity: l.target_quantity.minus(
          sum(
            l.allocations
              .filter((a) => a.status === STATUS.RESERVED)
              .map((a) => a.quantity),
          ),
        ),
      }));
      const rebuilt = await this.host.plan(
        tx,
        order.warehouse_id,
        outstanding,
        order.delivery_date,
        order.minimum_shelf_life_days,
      );
      if (
        result.substituteLineId &&
        rebuilt.items.find((item) => item.lineId === result.substituteLineId)
          ?.shortageQty
      )
        throw new ConflictException(
          'SKU thay thế không đủ tồn sau khi phân bổ các dòng khác',
        );
      const ref = await this.host.core.types(
        tx,
        REFERENCE_TYPE.OUTBOUND,
        actor,
      );
      for (const item of rebuilt.items)
        for (const allocation of item.allocations) {
          const stock = await this.host.core.lockInventory(
            tx,
            BigInt(allocation.inventoryId),
          );
          if (!this.host.core.eligible(stock))
            throw new ConflictException('Tồn thay thế không còn hợp lệ');
          assertOutboundLot(
            stock,
            minimumOutboundExpiry(
              order.delivery_date,
              new Date(),
              item.lineId
                ? (order.items.find((l) => Number(l.id) === item.lineId)
                    ?.minimum_shelf_life_days ?? order.minimum_shelf_life_days)
                : order.minimum_shelf_life_days,
            ),
          );
          await this.host.core.reserveBalance(
            tx,
            BigInt(allocation.inventoryId),
            decimal(allocation.allocatedQuantity),
          );
          const reservation = await tx.inventory_reservations.create({
            data: {
              inventory_id: BigInt(allocation.inventoryId),
              reference_type_id: ref,
              reference_id: order.order_no,
              quantity: allocation.allocatedQuantity,
              created_by: actor,
              updated_by: actor,
            },
          });
          await tx.outbound_allocations.create({
            data: {
              line_id: BigInt(item.lineId),
              inventory_id: BigInt(allocation.inventoryId),
              quantity: allocation.allocatedQuantity,
              reservation_id: reservation.id,
              status: STATUS.RESERVED,
            },
          });
        }
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: {
          status: sum(order.items.map((l) => l.target_quantity)).isZero()
            ? STATUS.CANCELLED
            : rebuilt.hasShortage
              ? STATUS.SHORTAGE
              : STATUS.RESERVED,
          updated_by: actor,
        },
      });
      return {
        ...result,
        order: this.host.view(
          await this.host.order(tx, dto.warehouseId, dto.orderNo),
        ),
      };
    });
  }

  async handlePickingShortage(
    tx: Tx,
    actor: bigint,
    order: Order,
    dto: HandleShortageDto,
    fingerprint: string,
  ) {
    if (!order.pick_task) throw new ConflictException('Đơn chưa có phiếu soạn');
    await assertAssignment(
      tx,
      REFERENCE_TYPE.OUTBOUND,
      order.id,
      actor,
      true,
      true,
      true,
    );
    await assertPickingLocationsAvailable(tx, order.id);
    const line = this.host.selectLine(order, dto.skuId, dto.lineId);
    const allocations = live(line);
    const unpicked = sum(
      allocations.map((a) => a.quantity.minus(a.picked_quantity)),
    );
    const missing = positive(dto.missingQuantity ?? unpicked);
    if (missing.greaterThan(unpicked))
      throw new BadRequestException('Lượng thiếu vượt phần chưa soạn');
    const fulfilled = line.target_quantity.minus(missing);
    let remaining = missing;
    const missingByInventory = new Map<bigint, Prisma.Decimal>();
    for (const allocation of allocations) {
      if (!remaining.greaterThan(0)) break;
      const unpickedQty = allocation.quantity.minus(allocation.picked_quantity);
      const removed = Prisma.Decimal.min(remaining, unpickedQty);
      if (!removed.greaterThan(0)) continue;
      if (
        !allocation.reservation ||
        allocation.reservation.status !== STATUS.ACTIVE ||
        !allocation.reservation.quantity.equals(unpickedQty)
      )
        throw new ConflictException(
          'Giữ hàng nguồn đã thay đổi; tải lại phiếu',
        );
      await this.host.core.reserveBalance(
        tx,
        allocation.inventory_id,
        removed.negated(),
      );
      const held = unpickedQty.minus(removed);
      await tx.inventory_reservations.update({
        where: { id: allocation.reservation_id! },
        data: held.isZero()
          ? {
              status: STATUS.COMPLETED,
              released_at: new Date(),
              updated_by: actor,
            }
          : { quantity: held, updated_by: actor },
      });
      const reduced = allocation.quantity.minus(removed);
      await tx.outbound_allocations.update({
        where: { id: allocation.id },
        data: reduced.isZero()
          ? { status: STATUS.RELEASED }
          : {
              quantity: reduced,
              status: reduced.equals(allocation.picked_quantity)
                ? STATUS.PICKED
                : STATUS.RESERVED,
            },
      });
      missingByInventory.set(
        allocation.inventory_id,
        (missingByInventory.get(allocation.inventory_id) ?? decimal(0)).plus(
          removed,
        ),
      );
      remaining = remaining.minus(removed);
    }
    const adjustmentIds: string[] = [];
    for (const [inventoryId, quantity] of missingByInventory) {
      const stock = await this.host.core.lockInventory(tx, inventoryId);
      const request =
        await this.host.core.ledger.requestAdjustmentInTransaction(
          tx,
          inventoryId,
          stock.qty_on_hand.minus(quantity),
          `Thiếu thực tế khi soạn đơn ${order.order_no}: ${quantity}. ${dto.note ?? ''}`.slice(
            0,
            2000,
          ),
          actor,
        );
      adjustmentIds.push(request.id.toString());
    }
    const result: Record<string, unknown> = {
      orderNo: order.order_no,
      lineId: Number(line.id),
      action: dto.action,
      fulfilledQuantity: number(fulfilled),
      shortageQuantity: number(missing),
      note: dto.note ?? null,
      adjustmentRequestIds: adjustmentIds,
    };
    if (dto.action === ShortageAction.BACKORDER) {
      const backorder = await tx.outbound_orders.create({
        data: {
          order_no: `BO-${randomUUID()}`,
          parent_order_id: order.id,
          warehouse_id: order.warehouse_id,
          customer_name: order.customer_name,
          customer_phone: order.customer_phone,
          shipping_address: order.shipping_address,
          minimum_shelf_life_days: order.minimum_shelf_life_days,
          delivery_date: order.delivery_date,
          note: dto.note,
          created_by: actor,
          updated_by: actor,
          items: {
            create: {
              sku_id: line.sku_id,
              minimum_shelf_life_days: line.minimum_shelf_life_days,
              requested_quantity: missing,
              base_quantity: missing,
              target_quantity: missing,
              unit_price: baseUnitPrice(line),
            },
          },
        },
      });
      result.backorderNo = backorder.order_no;
      result.backorderId = Number(backorder.id);
    } else if (dto.action === ShortageAction.SUBSTITUTION) {
      if (!dto.substituteSkuId || BigInt(dto.substituteSkuId) === line.sku_id)
        throw new BadRequestException('Chọn SKU thay thế khác SKU gốc');
      await assertSubstitutionManager(tx, actor, order.warehouse_id);
      const terms = substitutionTerms(dto, line, missing);
      const units = await tx.sku_uoms.findMany({
        where: {
          sku_id: { in: [line.sku_id, BigInt(dto.substituteSkuId)] },
          is_base: true,
          is_active: true,
        },
      });
      if (units.length !== 2)
        throw new BadRequestException(
          'Hai SKU phải có đơn vị chuẩn đang hoạt động',
        );
      const replacement = await this.host.plan(
        tx,
        order.warehouse_id,
        [
          {
            sku_id: BigInt(dto.substituteSkuId),
            target_quantity: terms.replacementQuantity,
            minimum_shelf_life_days: line.minimum_shelf_life_days,
          },
        ],
        order.delivery_date,
        order.minimum_shelf_life_days,
      );
      if (replacement.hasShortage)
        throw new ConflictException('SKU thay thế không đủ tồn hợp lệ');
      const substitute = await tx.outbound_order_lines.create({
        data: {
          order_id: order.id,
          sku_id: BigInt(dto.substituteSkuId),
          minimum_shelf_life_days: line.minimum_shelf_life_days,
          requested_quantity: terms.replacementQuantity,
          base_quantity: terms.replacementQuantity,
          target_quantity: terms.replacementQuantity,
          unit_price: terms.replacementUnitPrice,
        },
      });
      result.substituteLineId = Number(substitute.id);
      result.substituteSkuId = dto.substituteSkuId;
      result.substitutionAgreement = await recordSubstitution(
        tx,
        actor,
        order.id,
        line.id,
        substitute.id,
        missing,
        terms,
      );
      let sequence = Math.max(
        0,
        ...order.pick_task.items.map((i) => i.sequence),
      );
      for (const candidate of replacement.items[0].allocations) {
        const stock = await this.host.core.lockInventory(
          tx,
          BigInt(candidate.inventoryId),
        );
        if (!this.host.core.eligible(stock))
          throw new ConflictException('Tồn thay thế đã thay đổi');
        assertOutboundLot(
          stock,
          minimumOutboundExpiry(
            order.delivery_date,
            new Date(),
            line.minimum_shelf_life_days ?? order.minimum_shelf_life_days,
          ),
        );
        const quantity = decimal(candidate.allocatedQuantity);
        await this.host.core.reserveBalance(tx, stock.id, quantity);
        const hold = await tx.inventory_reservations.create({
          data: {
            inventory_id: stock.id,
            reference_type_id: await this.host.core.types(
              tx,
              REFERENCE_TYPE.OUTBOUND,
              actor,
            ),
            reference_id: order.order_no,
            quantity,
            created_by: actor,
            updated_by: actor,
          },
        });
        const added = await tx.outbound_allocations.create({
          data: {
            line_id: substitute.id,
            inventory_id: stock.id,
            quantity,
            reservation_id: hold.id,
            status: STATUS.RESERVED,
          },
        });
        await tx.pick_task_lines.create({
          data: {
            task_id: order.pick_task.id,
            allocation_id: added.id,
            sequence: ++sequence,
          },
        });
      }
    } else if (dto.action !== ShortageAction.SHORT_SHIP)
      throw new BadRequestException('Phương án không hợp lệ');
    await tx.outbound_order_lines.update({
      where: { id: line.id },
      data: {
        target_quantity: fulfilled,
        cancelled_quantity: { increment: missing },
      },
    });
    await tx.outbound_shortage_actions.create({
      data: {
        line_id: line.id,
        action: dto.action,
        quantity: missing,
        result: json(result),
        created_by: actor,
        request_key: dto.requestKey,
        fingerprint,
      },
    });
    const updated = await this.host.order(tx, dto.warehouseId, dto.orderNo);
    const required = sum(updated.items.map((l) => l.target_quantity));
    const complete = updated.items.every((l) =>
      sum(live(l).map((a) => a.picked_quantity)).equals(l.target_quantity),
    );
    await tx.pick_tasks.update({
      where: { id: order.pick_task.id },
      data: {
        status: required.isZero()
          ? STATUS.CANCELLED
          : complete
            ? STATUS.COMPLETED
            : STATUS.IN_PROGRESS,
        updated_by: actor,
      },
    });
    await tx.outbound_orders.update({
      where: { id: order.id },
      data: {
        status: required.isZero()
          ? STATUS.CANCELLED
          : complete
            ? STATUS.STAGED
            : STATUS.PICKING,
        updated_by: actor,
      },
    });
    await assertPickingLocationsAvailable(tx, order.id);
    if (result.substituteLineId && !complete)
      await invalidateAssignment(tx, REFERENCE_TYPE.OUTBOUND, order.id, actor);
    return {
      ...result,
      order: this.host.view(
        await this.host.order(tx, dto.warehouseId, dto.orderNo),
      ),
    };
  }
}
