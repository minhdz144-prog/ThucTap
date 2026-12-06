import { allocationShelfLife } from './outbound-schedule';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import {
  HASH_ALGORITHM,
  HASH_ENCODING,
  HASH_PREFIX_LENGTH,
  LOCATION_PURPOSE,
  OUTBOUND_ORDER_INCLUDE,
  PERMISSION,
  QUERY_MODE,
  REFERENCE_TYPE,
  SORT_ORDER,
  STATUS,
  UOM_TYPE,
} from '../../../common/constant';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';
import { dateFilter } from '../operations/dto/operation-query.dto';
import {
  assertOutboundLot,
  minimumOutboundExpiry,
} from '../operations/lot-policy';
import { assertAssignment } from '../operations/operation-assignment.service';
import {
  assertState,
  json,
  number,
  positive,
  sum,
} from '../operations/operations-core.service';
import { assertPickingLocationsAvailable } from '../operations/picking-location-access';
import { listWarehouseFilter } from '../operations/warehouse-scope';
import { CatchWeightDto } from './dto/catch-weight.dto';
import { ConfirmPickDto } from './dto/confirm-pick.dto';
import { CreatePickTaskDto } from './dto/create-pick-task.dto';
import { OutboundListQueryDto } from './dto/outbound-list-query.dto';
import { live } from './outbound-order';
import { confirmedPutawayEntries } from './outbound-putaway-codes';
import {
  commercialQuantities,
  splitActualQuantity,
} from './outbound-quantities';
import type { OutboundService } from './outbound.service';

export class OutboundPickingService {
  constructor(private readonly host: OutboundService) {}

  async createPickTask(dto: CreatePickTaskDto) {
    return this.host.core.write(dto.warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      assertState(order.status, [STATUS.RESERVED, STATUS.PICKING]);
      const allocations = order.items.flatMap(live);
      if (order.pick_task && order.pick_task.status !== STATUS.CANCELLED)
        return { ...order.pick_task, replayed: true };
      await this.host.assertAllocationLots(tx, order, allocations);
      if (
        !allocations.length ||
        order.items.some(
          (l) => !sum(live(l).map((a) => a.quantity)).equals(l.target_quantity),
        ) ||
        allocations.some(
          (a) => !a.reservation || a.reservation.status !== STATUS.ACTIVE,
        )
      )
        throw new ConflictException(
          'Đơn phải được giữ đủ hàng sau xử lý thiếu',
        );
      if (dto.assignedTo) {
        const user = await tx.users.findUnique({
          where: { id: BigInt(dto.assignedTo) },
        });
        const role = await tx.user_roles.findFirst({
          where: {
            user_id: BigInt(dto.assignedTo),
            is_active: true,
            OR: [{ warehouse_id: order.warehouse_id }, { warehouse_id: null }],
            AND: [
              {
                OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
              },
            ],
            role: {
              role_permissions: {
                some: { permission: { code: PERMISSION.OUTBOUND.PICK } },
              },
            },
          },
        });
        if (!user || user.status !== STATUS.ACTIVE || user.is_deleted || !role)
          throw new BadRequestException(
            'Nhân viên không có quyền picking tại kho',
          );
      }
      allocations.sort(
        (a, b) =>
          a.inventory.location.code.localeCompare(b.inventory.location.code) ||
          (a.id < b.id ? -1 : 1),
      );
      if (order.pick_task)
        await tx.pick_task_lines.deleteMany({
          where: { task_id: order.pick_task.id },
        });
      const data = {
        status: STATUS.REQUESTED,
        assigned_to: dto.assignedTo ? BigInt(dto.assignedTo) : null,
        note: dto.note,
        updated_by: actor,
        items: {
          create: allocations.map((a, i) => ({
            allocation_id: a.id,
            sequence: i + 1,
          })),
        },
      };
      const assignment = await tx.operation_assignments.findUnique({
        where: {
          document_type_document_id: {
            document_type: REFERENCE_TYPE.OUTBOUND,
            document_id: order.id,
          },
        },
      });
      if (!assignment && dto.assignedTo)
        throw new ConflictException(
          'Cần quản lý phân công trên đơn trước; không giao nhân viên trực tiếp qua phiếu soạn.',
        );
      if (assignment) {
        if (dto.assignedTo && BigInt(dto.assignedTo) !== assignment.assigned_to)
          throw new ConflictException(
            'Nhân viên phiếu soạn phải khớp phân công của đơn.',
          );
        data.assigned_to = assignment.assigned_to;
      }
      const task = order.pick_task
        ? await tx.pick_tasks.update({
            where: { id: order.pick_task.id },
            data,
            include: { items: true },
          })
        : await tx.pick_tasks.create({
            data: {
              ...data,
              task_no: `PICK-${randomUUID()}`,
              order_id: order.id,
              created_by: actor,
            },
            include: { items: true },
          });
      return {
        ...task,
        orderNo: order.order_no,
        route: allocations.map((a, i) => ({
          sequence: i + 1,
          allocationId: Number(a.id),
          inventoryId: Number(a.inventory_id),
          locationCode: a.inventory.location.code,
          lotNo: a.inventory.lot?.lot_no ?? null,
          skuId: Number(a.inventory.sku_id),
          pickQuantity: number(a.quantity),
        })),
      };
    });
  }

  async startPick(id: number, warehouseId: number) {
    return this.host.core.write(warehouseId, async (tx, actor) => {
      const task = await tx.pick_tasks.findFirst({
        where: { id: BigInt(id), order: { warehouse_id: BigInt(warehouseId) } },
      });
      if (!task) throw new NotFoundException('Lệnh picking không thuộc kho');
      await assertAssignment(
        tx,
        REFERENCE_TYPE.OUTBOUND,
        task.order_id,
        actor,
        true,
        true,
        true,
      );
      await assertPickingLocationsAvailable(tx, task.order_id);
      if (task.assigned_to && task.assigned_to !== actor)
        throw new ForbiddenException('Phiếu soạn đã giao cho nhân viên khác');
      assertState(task.status, [STATUS.REQUESTED]);
      const order = await this.host.order(
        tx,
        warehouseId,
        undefined,
        Number(task.order_id),
      );
      await this.host.assertAllocationLots(
        tx,
        order,
        order.items.flatMap(live),
      );
      await tx.outbound_orders.update({
        where: { id: task.order_id },
        data: { status: STATUS.PICKING, updated_by: actor },
      });
      return tx.pick_tasks.update({
        where: { id: task.id },
        data: { status: STATUS.IN_PROGRESS, updated_by: actor },
      });
    });
  }

  async confirmPick(dto: ConfirmPickDto) {
    if (
      !dto.requestKey?.trim() ||
      dto.requestKey.length > 100 ||
      !dto.picks?.length
    )
      throw new BadRequestException(
        'Cần requestKey ổn định và ít nhất một dòng lấy hàng',
      );
    return this.host.core.write(dto.warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      await assertAssignment(
        tx,
        REFERENCE_TYPE.OUTBOUND,
        order.id,
        actor,
        true,
        true,
        true,
      );
      if (order.pick_task?.assigned_to && order.pick_task.assigned_to !== actor)
        throw new ForbiddenException('Phiếu soạn đã giao cho nhân viên khác');
      const fingerprint = createHash(HASH_ALGORITHM)
        .update(
          JSON.stringify({
            warehouseId: dto.warehouseId,
            orderNo: dto.orderNo,
            stagingLocationId: dto.stagingLocationId,
            picks: dto.picks
              .map((p) => [
                p.allocationId ?? null,
                p.inventoryId,
                p.pickedQuantity,
              ])
              .sort((a, b) =>
                JSON.stringify(a).localeCompare(JSON.stringify(b)),
              ),
          }),
        )
        .digest(HASH_ENCODING);
      const previous = await tx.pick_confirmations.findUnique({
        where: { request_key: dto.requestKey },
      });
      if (previous) {
        if (
          previous.task_id !== order.pick_task?.id ||
          previous.fingerprint !== fingerprint
        )
          throw new ConflictException('requestKey đã dùng với dữ liệu khác');
        return {
          ...(previous.result as Record<string, unknown>),
          replayed: true,
        };
      }
      await assertPickingLocationsAvailable(tx, order.id);
      assertState(order.status, [STATUS.RESERVED, STATUS.PICKING]);
      if (!order.pick_task)
        throw new ConflictException('Chưa tạo lệnh picking');
      assertState(order.pick_task.status, [
        STATUS.REQUESTED,
        STATUS.IN_PROGRESS,
      ]);
      const staging = await this.host.core.location(
        tx,
        BigInt(dto.stagingLocationId),
        order.warehouse_id,
        LOCATION_PURPOSE.STAGING,
      );
      const allocations = order.items.flatMap(live);
      if (
        allocations.some(
          (a) =>
            a.staging_inventory &&
            a.staging_inventory.location_id !== staging.id,
        )
      )
        throw new ConflictException(
          'Một đơn dùng một BIN staging; chọn lại BIN đã dùng cho đơn',
        );
      const seen = new Set<string>();
      for (const pick of dto.picks) {
        const matches = allocations.filter(
          (a) =>
            a.inventory_id === BigInt(pick.inventoryId) &&
            (!pick.allocationId || a.id === BigInt(pick.allocationId)),
        );
        if (matches.length !== 1)
          throw new BadRequestException(
            'Cần allocationId thuộc lệnh picking để xác nhận',
          );
        const allocation = matches[0];
        if (
          !order.pick_task.items.some(
            (line) => line.allocation_id === allocation.id,
          ) ||
          seen.has(allocation.id.toString())
        )
          throw new BadRequestException(
            'Dòng picking không hợp lệ hoặc bị lặp',
          );
        seen.add(allocation.id.toString());
        const qty = positive(pick.pickedQuantity);
        const remaining = allocation.quantity.minus(allocation.picked_quantity);
        if (
          qty.greaterThan(remaining) ||
          !allocation.reservation ||
          allocation.reservation.status !== STATUS.ACTIVE ||
          !allocation.reservation.quantity.equals(remaining)
        )
          throw new ConflictException('Lấy hàng vượt giữ hàng còn lại của đơn');
        await lockAndAssertLocationsAvailable(tx, [
          allocation.inventory.location_id,
          staging.id,
        ]);
        const inv = await this.host.core.lockInventory(
          tx,
          allocation.inventory_id,
        );
        if (
          inv.warehouse_id !== order.warehouse_id ||
          !this.host.core.eligible(inv)
        )
          throw new BadRequestException('Hàng nguồn không còn hợp lệ');
        assertOutboundLot(
          inv,
          minimumOutboundExpiry(
            order.delivery_date,
            new Date(),
            allocationShelfLife(order, allocation.line_id),
          ),
        );
        if (
          allocation.staging_inventory &&
          allocation.staging_inventory.location_id !== staging.id
        )
          throw new BadRequestException(
            'Một phân bổ phải dùng cùng vị trí staging',
          );
        await this.host.core.reserveBalance(tx, inv.id, qty.negated());
        await tx.inventory_reservations.update({
          where: { id: allocation.reservation_id },
          data: qty.equals(remaining)
            ? {
                status: STATUS.COMPLETED,
                released_at: new Date(),
                updated_by: actor,
              }
            : { quantity: remaining.minus(qty), updated_by: actor },
        });
        await this.host.core.move(
          tx,
          actor,
          {
            warehouseId: order.warehouse_id,
            code: REFERENCE_TYPE.PICK,
            no: order.order_no,
            lineId: allocation.line_id.toString(),
          },
          inv.location_id,
          staging.id,
          inv.sku_id,
          inv.lot_id,
          qty,
          `PICK:${order.id}:${createHash(HASH_ALGORITHM).update(dto.requestKey).digest(HASH_ENCODING).slice(0, HASH_PREFIX_LENGTH)}:${allocation.id}`,
        );
        const staged = await this.host.core.inventory(
          tx,
          staging.id,
          inv.sku_id,
          inv.lot_id,
        );
        await this.host.core.reserveBalance(tx, staged.id, qty);
        const stagedRes = allocation.staging_reservation_id
          ? await tx.inventory_reservations.update({
              where: { id: allocation.staging_reservation_id },
              data: { quantity: { increment: qty }, updated_by: actor },
            })
          : await tx.inventory_reservations.create({
              data: {
                inventory_id: staged.id,
                reference_type_id: await this.host.core.types(
                  tx,
                  REFERENCE_TYPE.OUTBOUND_STAGED,
                  actor,
                ),
                reference_id: order.order_no,
                quantity: qty,
                created_by: actor,
                updated_by: actor,
              },
            });
        await tx.outbound_allocations.update({
          where: { id: allocation.id },
          data: {
            picked_quantity: { increment: qty },
            staging_inventory_id: staged.id,
            staging_reservation_id: stagedRes.id,
            status: qty.equals(remaining) ? STATUS.PICKED : STATUS.RESERVED,
          },
        });
      }
      const updated = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      const complete = updated.items
        .flatMap(live)
        .every((a) => a.picked_quantity.equals(a.quantity));
      await tx.pick_tasks.update({
        where: { id: order.pick_task.id },
        data: {
          status: complete ? STATUS.COMPLETED : STATUS.IN_PROGRESS,
          updated_by: actor,
        },
      });
      await tx.outbound_orders.update({
        where: { id: order.id },
        data: {
          status: complete ? STATUS.STAGED : STATUS.PICKING,
          updated_by: actor,
        },
      });
      const result = this.host.view(
        await this.host.order(tx, dto.warehouseId, dto.orderNo),
      );
      await tx.pick_confirmations.create({
        data: {
          request_key: dto.requestKey,
          task_id: order.pick_task.id,
          fingerprint,
          result: json(result),
          created_by: actor,
        },
      });
      return result;
    });
  }

  async recordCatchWeight(dto: CatchWeightDto) {
    return this.host.core.write(dto.warehouseId, async (tx, actor) => {
      const order = await this.host.order(tx, dto.warehouseId, dto.orderNo);
      assertState(order.status, [STATUS.STAGED, STATUS.PACKING]);
      const line = this.host.selectLine(order, dto.skuId, dto.lineId);
      if (!line.sku.is_catch_weight || !dto.uomId)
        throw new BadRequestException(
          'Chọn SKU hỗ trợ cân thực tế và đơn vị cân',
        );
      const uom = await tx.uoms.findUnique({
        where: { id: BigInt(dto.uomId) },
      });
      const baseUom = await tx.sku_uoms.findFirst({
        where: { sku_id: line.sku_id, is_base: true, is_active: true },
        include: { uom: true },
      });
      if (
        !uom?.is_active ||
        uom.uom_type !== UOM_TYPE.WEIGHT ||
        baseUom?.uom.uom_type !== UOM_TYPE.WEIGHT
      )
        throw new BadRequestException(
          'Cân thực tế yêu cầu đơn vị cân và đơn vị tồn chuẩn là khối lượng',
        );
      const actual = await this.host.core.base(
        tx,
        line.sku_id,
        dto.actualWeight,
        dto.uomId,
      );
      const prior = await tx.outbound_weights.findFirst({
        where: { line_id: line.id },
        orderBy: { id: 'desc' },
      });
      if (
        line.actual_quantity?.equals(actual) &&
        prior?.actual_weight.equals(dto.actualWeight) &&
        prior.uom_id === BigInt(dto.uomId) &&
        prior.theoretical_quantity.equals(dto.theoreticalQuantity)
      )
        return {
          ...prior,
          actualQuantity: actual,
          ...commercialQuantities(line, actual),
          replayed: true,
        };
      const allocations = live(line).sort((a, b) => (a.id < b.id ? -1 : 1));
      const total = sum(allocations.map((a) => a.quantity));
      if (!positive(dto.theoreticalQuantity).equals(total))
        throw new ConflictException(
          'Lượng lý thuyết đã thay đổi; tải lại trước khi cân',
        );
      if (
        !allocations.length ||
        allocations.some(
          (a) =>
            !a.picked_quantity.equals(a.quantity) ||
            a.packed_quantity.greaterThan(0) ||
            !a.staging_inventory_id ||
            !a.staging_reservation_id,
        )
      )
        throw new ConflictException(
          'Cần soạn đủ dòng hàng và cân trước khi đóng gói',
        );
      if (
        order.packages.some(
          (p) =>
            p.status !== STATUS.CANCELLED &&
            p.items.some((i) =>
              allocations.some((a) => a.id === i.allocation_id),
            ),
        )
      )
        throw new ConflictException(
          'Hủy kiện chưa xuất của dòng hàng trước khi cân lại',
        );
      await this.host.assertAllocationLots(tx, order, allocations, true);
      const portions = splitActualQuantity(
        actual,
        allocations.map((a) => a.quantity),
      );
      const saved = await tx.outbound_weights.create({
        data: {
          line_id: line.id,
          uom_id: BigInt(dto.uomId),
          theoretical_quantity: dto.theoreticalQuantity,
          actual_weight: dto.actualWeight,
          note: dto.note,
          created_by: actor,
        },
      });
      for (let index = 0; index < allocations.length; index++) {
        const allocation = allocations[index],
          quantity = portions[index],
          delta = quantity.minus(allocation.quantity);
        const source = await this.host.core.lockInventory(
          tx,
          allocation.inventory_id,
        );
        const staged = await this.host.core.lockInventory(
          tx,
          allocation.staging_inventory_id!,
        );
        const hold = await tx.inventory_reservations.findUniqueOrThrow({
          where: { id: allocation.staging_reservation_id! },
        });
        if (
          hold.status !== STATUS.ACTIVE ||
          !hold.quantity.equals(allocation.quantity) ||
          hold.inventory_id !== staged.id
        )
          throw new ConflictException(
            'Lượng giữ tại tập kết đã thay đổi; tải lại đơn',
          );
        if (delta.isPositive()) {
          if (
            !this.host.core.eligible(source) ||
            source.qty_on_hand.minus(source.qty_reserved).lessThan(delta)
          )
            throw new ConflictException(
              'Không đủ tồn nguồn cho lượng cân tăng; kiểm tra lại số cân',
            );
          assertOutboundLot(
            source,
            minimumOutboundExpiry(
              order.delivery_date,
              new Date(),
              allocationShelfLife(order, allocation.line_id),
            ),
          );
        }
        if (delta.isNegative())
          await this.host.core.reserveBalance(tx, staged.id, delta);
        if (!delta.isZero())
          await this.host.core.move(
            tx,
            actor,
            {
              warehouseId: order.warehouse_id,
              code: REFERENCE_TYPE.PICK,
              no: order.order_no,
              lineId: line.id.toString(),
            },
            delta.isPositive() ? source.location_id : staged.location_id,
            delta.isPositive() ? staged.location_id : source.location_id,
            source.sku_id,
            source.lot_id,
            delta.abs(),
            `CATCH_WEIGHT:${saved.id}:${allocation.id}`,
          );
        if (delta.isPositive())
          await this.host.core.reserveBalance(tx, staged.id, delta);
        await tx.inventory_reservations.update({
          where: { id: allocation.staging_reservation_id! },
          data: quantity.isZero()
            ? {
                status: STATUS.RELEASED,
                released_at: new Date(),
                updated_by: actor,
              }
            : { quantity, updated_by: actor },
        });
        await tx.outbound_allocations.update({
          where: { id: allocation.id },
          data: quantity.isZero()
            ? { picked_quantity: 0, status: STATUS.RELEASED }
            : { quantity, picked_quantity: quantity, status: STATUS.PICKED },
        });
      }
      await tx.outbound_order_lines.update({
        where: { id: line.id },
        data: { actual_quantity: actual, target_quantity: actual },
      });
      return {
        ...saved,
        actualQuantity: actual,
        ...commercialQuantities(line, actual),
        weightVariance: number(actual.minus(total)),
        variancePercentage: number(
          actual.minus(total).div(total).mul(100).toDecimalPlaces(2),
        ),
      };
    });
  }

  async listPickTasks(query: OutboundListQueryDto) {
    const warehouseFilter = this.host.listWarehouseFilter(query.warehouseId);
    const putaways = query.search
      ? await confirmedPutawayEntries(this.host.prisma, {
          ...listWarehouseFilter(this.host.prisma, query.warehouseId),
          reference_id: {
            contains: query.search,
            mode: QUERY_MODE.INSENSITIVE,
          },
        })
      : [];
    const where: Prisma.pick_tasksWhereInput = {
      order: warehouseFilter,
      created_at: dateFilter(query),
      ...(query.search
        ? {
            OR: [
              {
                task_no: {
                  contains: query.search,
                  mode: QUERY_MODE.INSENSITIVE,
                },
              },
              ...putaways.map((entry) => ({
                order: { warehouse_id: entry.warehouse_id },
                created_at: { gte: entry.created_at },
                items: {
                  some: {
                    allocation: {
                      status: { not: STATUS.RELEASED },
                      inventory: {
                        location_id: entry.location_id,
                        sku_id: entry.sku_id,
                        lot_id: entry.lot_id,
                      },
                    },
                  },
                },
              })),
            ],
          }
        : {}),
    };
    const filtered = {
      ...where,
      ...(query.status ? { status: query.status } : {}),
    };
    const [tasks, total, stats] = await Promise.all([
      this.host.prisma.pick_tasks.findMany({
        where: filtered,
        include: {
          order: {
            include: {
              ...OUTBOUND_ORDER_INCLUDE,
              warehouse: { select: { id: true, name: true } },
            },
          },
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [{ created_at: SORT_ORDER.DESC }, { id: SORT_ORDER.DESC }],
      }),
      this.host.prisma.pick_tasks.count({ where: filtered }),
      this.host.prisma.pick_tasks.groupBy({
        by: ['status'],
        where,
        _count: true,
      }),
    ]);
    const views = await this.host.pickingViews(tasks.map((task) => task.order));
    return {
      items: tasks.map((task, index) => ({
        ...task,
        putawayTaskNos: views[index].pick_task?.putawayTaskNos ?? [],
        order: { ...views[index], warehouse: task.order.warehouse },
        progress: views[index].progress,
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

  async getPickTask(id: number, warehouseId: number) {
    this.host.core.scope(BigInt(warehouseId));
    const task = await this.host.prisma.pick_tasks.findFirst({
      where: { id: BigInt(id), order: { warehouse_id: BigInt(warehouseId) } },
    });
    if (!task) throw new NotFoundException('Lệnh picking không thuộc kho');
    return this.host.getOrder(Number(task.order_id), warehouseId);
  }
}
