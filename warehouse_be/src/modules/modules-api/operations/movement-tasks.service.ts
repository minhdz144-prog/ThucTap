import {
  assertAssignment,
  invalidateAssignment,
} from '../operations/operation-assignment.service';
import {
  LOCATION_PURPOSE,
  LOCATION_TYPE,
  MOVEMENT_KIND,
  MOVEMENT_TASK_INCLUDE,
  MovementKind,
  QUERY_MODE,
  SORT_ORDER,
  STATUS,
  UOM_CODE,
} from '../../../common/constant';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import {
  OperationsCoreService,
  Tx,
  assertState,
  decimal,
  number,
  sum,
} from './operations-core.service';
import {
  CreateMovementTaskDto,
  MovementLineDto,
} from './dto/movement-task.dto';
import { OperationQueryDto, dateFilter } from './dto/operation-query.dto';
import { listWarehouseFilter } from './warehouse-scope';
import { lockAndAssertLocationsAvailable } from '../cycle-count/cycle-count-location-lock.helper';

export type { MovementKind } from '../../../common/constant';
@Injectable()
export class MovementTasksService {
  constructor(private readonly core: OperationsCoreService) {}

  async list(kind: MovementKind, query: OperationQueryDto) {
    const where: Prisma.movement_tasksWhereInput = {
      kind,
      ...listWarehouseFilter(this.core.prisma, query.warehouseId),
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
    const [items, total, stats] = await Promise.all([
      this.core.prisma.movement_tasks.findMany({
        where: { ...where, ...(query.status ? { status: query.status } : {}) },
        include: MOVEMENT_TASK_INCLUDE,
        orderBy: [{ created_at: SORT_ORDER.DESC }, { id: SORT_ORDER.DESC }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.core.prisma.movement_tasks.count({
        where: { ...where, ...(query.status ? { status: query.status } : {}) },
      }),
      this.core.prisma.movement_tasks.groupBy({
        by: ['status'],
        where,
        _count: true,
      }),
    ]);
    return {
      items,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
      stats: Object.fromEntries(stats.map((row) => [row.status, row._count])),
    };
  }

  async get(
    kind: MovementKind,
    id: number | bigint,
    warehouseId: number | bigint,
    tx: Tx = this.core.prisma,
  ) {
    this.core.scope(BigInt(warehouseId));
    const task = await tx.movement_tasks.findFirst({
      where: { id: BigInt(id), kind, warehouse_id: BigInt(warehouseId) },
      include: MOVEMENT_TASK_INCLUDE,
    });
    if (!task) throw new NotFoundException('Lệnh không tồn tại trong kho');
    return task;
  }

  async lines(
    tx: Tx,
    kind: MovementKind,
    warehouseId: bigint,
    items: MovementLineDto[],
    destinationWarehouseId = warehouseId,
  ) {
    if (!items?.length)
      throw new BadRequestException('Cần ít nhất một dòng hàng');
    const result = [];
    const used = new Map<string, Prisma.Decimal>();
    for (const item of items) {
      const sku = await this.core.sku(tx, BigInt(item.skuId));
      const from = await this.core.location(
        tx,
        BigInt(item.fromLocationId),
        warehouseId,
        kind === MOVEMENT_KIND.PUTAWAY ? LOCATION_PURPOSE.RECV : undefined,
      );
      const to = await this.core.location(
        tx,
        BigInt(item.toLocationId),
        destinationWarehouseId,
        undefined,
      );
      if (to.can_putaway === false || to.can_store === false)
        throw new BadRequestException('Ô đích không cho phép cất/lưu trữ hàng');
      if (
        kind === MOVEMENT_KIND.PUTAWAY &&
        ![LOCATION_PURPOSE.STORAGE, LOCATION_PURPOSE.NEAR_EXPIRY].includes(
          to.purpose as typeof LOCATION_PURPOSE.STORAGE,
        )
      )
        throw new BadRequestException(
          'Cất hàng phải vào ô lưu trữ hoặc ô cận hạn',
        );
      if (from.id === to.id)
        throw new BadRequestException('Nguồn và đích phải khác nhau');
      let lotId: bigint | null = null;
      if (sku.is_lot_tracked) {
        const lot = item.lotId
          ? await tx.lots.findUnique({ where: { id: BigInt(item.lotId) } })
          : item.lotNo
            ? await tx.lots.findUnique({
                where: {
                  sku_id_lot_no: { sku_id: sku.id, lot_no: item.lotNo },
                },
              })
            : null;
        if (
          !lot ||
          lot.sku_id !== sku.id ||
          (item.lotNo && lot.lot_no !== item.lotNo)
        )
          throw new BadRequestException('Lô không hợp lệ cho SKU');
        lotId = lot.id;
      } else if (item.lotId || item.lotNo)
        throw new BadRequestException('SKU không quản lý lô');
      if (
        to.purpose !== LOCATION_PURPOSE.QC &&
        to.purpose !== LOCATION_PURPOSE.DAMAGED &&
        to.purpose !== LOCATION_PURPOSE.EXPIRED
      )
        await this.core.assertCirculation(tx, sku.id, lotId);
      const quantity = await this.core.base(
        tx,
        sku.id,
        item.quantity,
        item.uomId,
      );
      const inv = await this.core.inventory(tx, from.id, sku.id, lotId);
      const key = `${from.id}:${sku.id}:${lotId}`;
      const needed = (used.get(key) ?? decimal(0)).plus(quantity);
      if (!inv || inv.qty_available.lessThan(needed))
        throw new ConflictException('Tồn khả dụng ở nguồn không đủ');
      used.set(key, needed);
      result.push({
        sku_id: sku.id,
        lot_id: lotId,
        uom_id: item.uomId ? BigInt(item.uomId) : null,
        from_location_id: from.id,
        to_location_id: to.id,
        requested_quantity: decimal(item.quantity),
        quantity,
      });
    }
    return result;
  }

  async create(kind: MovementKind, dto: CreateMovementTaskDto) {
    if (
      kind !== MOVEMENT_KIND.TRANSFER &&
      dto.destinationWarehouseId &&
      dto.destinationWarehouseId !== dto.warehouseId
    )
      throw new BadRequestException('Cất hàng chỉ thực hiện trong cùng kho');
    return this.core.write(
      dto.warehouseId,
      async (tx, actor) => {
        if (dto.receiptId) {
          const receipt = await tx.receipts.findFirst({
            where: {
              id: BigInt(dto.receiptId),
              warehouse_id: BigInt(dto.warehouseId),
              status: STATUS.CONFIRMED,
            },
          });
          if (!receipt || kind !== MOVEMENT_KIND.PUTAWAY)
            throw new BadRequestException(
              'Phiếu nhập xác nhận không thuộc kho',
            );
        }
        return tx.movement_tasks.create({
          data: {
            task_no:
              dto.taskNo ||
              `${kind === MOVEMENT_KIND.PUTAWAY ? 'PA' : 'TR'}-${randomUUID()}`,
            kind,
            warehouse_id: BigInt(dto.warehouseId),
            receipt_id: dto.receiptId ? BigInt(dto.receiptId) : null,
            destination_warehouse_id: dto.destinationWarehouseId
              ? BigInt(dto.destinationWarehouseId)
              : null,
            note: dto.note,
            created_by: actor,
            updated_by: actor,
            items: {
              create: await this.lines(
                tx,
                kind,
                BigInt(dto.warehouseId),
                dto.items,
                dto.destinationWarehouseId
                  ? BigInt(dto.destinationWarehouseId)
                  : BigInt(dto.warehouseId),
              ),
            },
          },
          include: MOVEMENT_TASK_INCLUDE,
        });
      },
      dto.destinationWarehouseId ? [BigInt(dto.destinationWarehouseId)] : [],
    );
  }

  async edit(kind: MovementKind, id: number, dto: CreateMovementTaskDto) {
    return this.core.write(
      dto.warehouseId,
      async (tx, actor) => {
        const task = await this.get(kind, id, dto.warehouseId, tx);
        assertState(task.status, [STATUS.REQUESTED]);
        if (
          (dto.taskNo && dto.taskNo !== task.task_no) ||
          (dto.receiptId && BigInt(dto.receiptId) !== task.receipt_id)
        )
          throw new BadRequestException(
            'Không thể đổi mã hoặc phiếu nhập của lệnh',
          );
        if (
          (dto.destinationWarehouseId
            ? BigInt(dto.destinationWarehouseId)
            : null) !== task.destination_warehouse_id
        )
          throw new BadRequestException(
            'Không thể đổi kho đích của phiếu đã lưu',
          );
        const items = await this.lines(
          tx,
          kind,
          task.warehouse_id,
          dto.items,
          task.destination_warehouse_id ?? task.warehouse_id,
        );
        await invalidateAssignment(tx, kind, task.id, actor);
        await tx.movement_task_lines.deleteMany({
          where: { task_id: task.id },
        });
        return tx.movement_tasks.update({
          where: { id: task.id },
          data: { note: dto.note, updated_by: actor, items: { create: items } },
          include: MOVEMENT_TASK_INCLUDE,
        });
      },
      dto.destinationWarehouseId ? [BigInt(dto.destinationWarehouseId)] : [],
    );
  }

  async action(
    kind: MovementKind,
    id: number | bigint,
    warehouseId: number,
    action: 'start' | 'cancel' | 'confirm',
  ) {
    const destination = (await this.get(kind, id, warehouseId))
      .destination_warehouse_id;
    return this.core.write(
      warehouseId,
      async (tx, actor) => {
        const task = await this.get(kind, id, warehouseId, tx);
        if (action === 'confirm' && task.status === STATUS.CONFIRMED)
          return { ...task, replayed: true };
        assertState(
          task.status,
          action === 'start'
            ? [STATUS.REQUESTED]
            : [STATUS.REQUESTED, STATUS.IN_PROGRESS],
        );
        if (action !== 'cancel')
          await assertAssignment(tx, kind, task.id, actor);
        if (action === 'confirm') {
          // Validate the entire document again; creation never guarantees future stock.
          await this.lines(
            tx,
            kind,
            task.warehouse_id,
            task.items.map((line) => ({
              skuId: Number(line.sku_id),
              fromLocationId: Number(line.from_location_id),
              toLocationId: Number(line.to_location_id),
              lotId: line.lot_id ? Number(line.lot_id) : undefined,
              quantity: number(line.quantity),
            })),
            task.destination_warehouse_id ?? task.warehouse_id,
          );
          for (const line of task.items) {
            await lockAndAssertLocationsAvailable(tx, [
              line.from_location_id,
              line.to_location_id,
            ]);
            await this.capacity(
              tx,
              line.to_location_id,
              line.sku_id,
              line.quantity,
            );

            const inv = await this.core.inventory(
              tx,
              line.from_location_id,
              line.sku_id,
              line.lot_id,
            );
            await this.core.lockInventory(tx, inv.id);
            await this.core.move(
              tx,
              actor,
              {
                warehouseId: task.warehouse_id,
                destinationWarehouseId:
                  task.destination_warehouse_id ?? undefined,
                code: kind,
                no: task.task_no,
                lineId: line.id.toString(),
              },
              line.from_location_id,
              line.to_location_id,
              line.sku_id,
              line.lot_id,
              line.quantity,
              `${kind}:${task.id}:${line.id}`,
            );
          }
        }
        return tx.movement_tasks.update({
          where: { id: task.id },
          data: {
            status:
              action === 'confirm'
                ? STATUS.CONFIRMED
                : action === 'cancel'
                  ? STATUS.CANCELLED
                  : STATUS.IN_PROGRESS,
            updated_by: actor,
          },
          include: MOVEMENT_TASK_INCLUDE,
        });
      },
      destination ? [destination] : [],
    );
  }

  async legacy(
    kind: MovementKind,
    dto: MovementLineDto & {
      warehouseId: number;
      putawayNo?: string;
      transferNo?: string;
      note?: string;
    },
    confirm: boolean,
  ) {
    const code =
      kind === MOVEMENT_KIND.PUTAWAY ? dto.putawayNo : dto.transferNo;
    if (confirm && !code)
      throw new BadRequestException(
        'Cần mã lệnh ổn định; tạo lệnh trước khi xác nhận',
      );
    let task =
      code &&
      (await this.core.prisma.movement_tasks.findFirst({
        where: { task_no: code, warehouse_id: BigInt(dto.warehouseId), kind },
        include: MOVEMENT_TASK_INCLUDE,
      }));
    if (task) {
      const line = task.items[0];
      if (
        task.items.length !== 1 ||
        line.sku_id !== BigInt(dto.skuId) ||
        line.from_location_id !== BigInt(dto.fromLocationId) ||
        line.to_location_id !== BigInt(dto.toLocationId) ||
        !line.requested_quantity.equals(dto.quantity) ||
        (line.uom_id ?? null) !== (dto.uomId ? BigInt(dto.uomId) : null) ||
        (dto.lotId && line.lot_id !== BigInt(dto.lotId)) ||
        (dto.lotNo && line.lot?.lot_no !== dto.lotNo)
      )
        throw new ConflictException('Mã lệnh đã dùng với dữ liệu khác');
    } else {
      if (confirm && kind === MOVEMENT_KIND.TRANSFER)
        throw new NotFoundException('Tạo phiếu điều chuyển trước khi xác nhận');
      task = await this.create(kind, {
        warehouseId: dto.warehouseId,
        taskNo: code,
        note: dto.note,
        items: [dto],
      });
    }
    return confirm
      ? this.action(kind, task.id, dto.warehouseId, 'confirm')
      : task;
  }

  async dimensions(tx: Tx, skuId: bigint) {
    const sku = await tx.skus.findUniqueOrThrow({
      where: { id: skuId },
      include: {
        sku_uoms: {
          where: { is_base: true, is_active: true },
          include: { uom: true },
        },
      },
    });
    const code = sku.sku_uoms[0]?.uom.code.toUpperCase();
    return {
      weight:
        sku.weight_per_base_unit ??
        (code === UOM_CODE.KG
          ? decimal(1)
          : code === UOM_CODE.G
            ? decimal('0.001')
            : null),
      volume: sku.volume_per_base_unit,
    };
  }

  async capacity(
    tx: Tx,
    locationId: bigint,
    skuId: bigint,
    incoming: Prisma.Decimal,
  ) {
    const location = await tx.locations.findUniqueOrThrow({
      where: { id: locationId },
      include: { inventory: true },
    });
    const dims = await this.dimensions(tx, skuId);
    for (const dimension of ['weight', 'volume'] as const) {
      const maximum = location[`max_${dimension}`];
      if (!maximum) continue;
      if (!dims[dimension])
        throw new BadRequestException(
          `Chưa có ${dimension} theo đơn vị chuẩn của SKU để kiểm tra sức chứa`,
        );
      const loads: Prisma.Decimal[] = [];
      for (const inv of location.inventory) {
        if (inv.qty_on_hand.isZero()) continue;
        const other = await this.dimensions(tx, inv.sku_id);
        if (!other[dimension])
          throw new BadRequestException(
            `Thiếu ${dimension} của hàng đang có trong vị trí`,
          );
        loads.push(inv.qty_on_hand.mul(other[dimension]));
      }
      if (sum(loads).plus(incoming.mul(dims[dimension])).greaterThan(maximum))
        throw new BadRequestException('Vị trí đích không đủ sức chứa');
    }
  }

  async suggest(
    warehouseId: number,
    skuId: number,
    quantity: number,
    uomId?: number,
  ) {
    const tx = this.core.prisma;
    await this.core.warehouse(tx, BigInt(warehouseId));
    const sku = await this.core.sku(tx, BigInt(skuId));
    const qty = await this.core.base(tx, sku.id, quantity, uomId);
    const locations = await tx.locations.findMany({
      where: {
        warehouse_id: BigInt(warehouseId),
        purpose: LOCATION_PURPOSE.STORAGE,
        location_type: LOCATION_TYPE.BIN,
        is_active: true,
        is_pickable: true,
        can_putaway: true,
        can_store: true,
      },
      include: { inventory: true },
      orderBy: { code: SORT_ORDER.ASC },
    });
    const candidates = [];
    for (const loc of locations) {
      try {
        await this.capacity(tx, loc.id, sku.id, qty);
      } catch (error) {
        if (error instanceof BadRequestException) continue;
        throw error;
      }
      candidates.push({
        locationId: Number(loc.id),
        code: loc.code,
        fullPath: loc.full_path,
        currentLoad: number(sum(loc.inventory.map((inv) => inv.qty_on_hand))),
        maxWeight: loc.max_weight ? number(loc.max_weight) : null,
        availableCapacity: await this.availableCapacity(tx, loc.id, sku.id),
        isRecommended: false,
      });
    }
    candidates.sort(
      (a, b) => a.currentLoad - b.currentLoad || a.code.localeCompare(b.code),
    );
    if (candidates[0]) candidates[0].isRecommended = true;
    return {
      warehouseId,
      skuId,
      skuCode: sku.sku_code,
      skuName: sku.name,
      quantityToPutaway: number(qty),
      recommendedLocations: candidates,
    };
  }

  async availableCapacity(tx: Tx, locationId: bigint, skuId: bigint) {
    const loc = await tx.locations.findUniqueOrThrow({
      where: { id: locationId },
      include: { inventory: true },
    });
    const dims = await this.dimensions(tx, skuId);
    let capacity: Prisma.Decimal | null = null;
    for (const key of ['weight', 'volume'] as const) {
      if (!loc[`max_${key}`]) continue;
      let load = decimal(0);
      for (const inv of loc.inventory)
        if (inv.qty_on_hand.greaterThan(0))
          load = load.plus(
            inv.qty_on_hand.mul((await this.dimensions(tx, inv.sku_id))[key]),
          );
      const remaining = Prisma.Decimal.max(
        0,
        loc[`max_${key}`].minus(load),
      ).div(dims[key]);
      capacity =
        capacity === null ? remaining : Prisma.Decimal.min(capacity, remaining);
    }
    return capacity === null ? null : number(capacity);
  }

  async pending(warehouseId: number, receiptId?: number) {
    this.core.scope(BigInt(warehouseId));
    let receiptFilter: Prisma.inventoryWhereInput[] | undefined;
    if (receiptId) {
      const receipt = await this.core.prisma.receipts.findFirst({
        where: {
          id: BigInt(receiptId),
          warehouse_id: BigInt(warehouseId),
          status: STATUS.CONFIRMED,
        },
        include: { items: true },
      });
      if (!receipt)
        throw new NotFoundException('Phiếu nhập xác nhận không thuộc kho');
      receiptFilter = receipt.items
        .filter(
          (line) => line.location_id && line.received_quantity?.greaterThan(0),
        )
        .map((line) => ({
          sku_id: line.sku_id,
          location_id: line.location_id,
          ...(line.lot_no
            ? { lot: { lot_no: line.lot_no } }
            : { lot_id: null }),
        }));
    }
    return this.core.prisma.inventory.findMany({
      where: {
        warehouse_id: BigInt(warehouseId),
        ...(receiptFilter ? { OR: receiptFilter } : {}),
        qty_available: { gt: 0 },
        location: {
          purpose: LOCATION_PURPOSE.RECV,
          location_type: LOCATION_TYPE.BIN,
          is_active: true,
        },
      },
      include: { sku: true, lot: true, location: true },
    });
  }
}
