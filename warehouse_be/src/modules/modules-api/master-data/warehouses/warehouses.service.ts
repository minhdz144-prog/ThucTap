import { masterDataActorId } from '../helpers/actor.helper';
import {
  LOCATION_CHILD_TYPE,
  LOCATION_PURPOSE,
  LOCATION_TYPE,
  NON_PICKABLE_LOCATION_PURPOSES,
  SORT_ORDER,
  STATUS,
  WAREHOUSE_SCOPE_MODE,
} from '../../../../common/constant';

import { Prisma } from '@prisma/client';
import { assertBinCapacity } from '../../inventory/location-capacity';
import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';
import {
  CreateWarehouseDto,
  CreateLocationDto,
  UpdateWarehouseDto,
  UpdateLocationDto,
} from '../dto/warehouse-location.dto';
import {
  mapWarehouseToCamelCase,
  mapLocationToCamelCase,
} from '../helpers/mapper.helper';
@Injectable()
export class WarehousesService {
  constructor(private readonly prisma: PrismaService) {}

  // ================= Warehouses =================
  async findAllWarehouses() {
    const scope = this.prisma.currentWarehouseScope();
    const scopedIds =
      scope?.kind === WAREHOUSE_SCOPE_MODE.SELECTED
        ? [scope.warehouseId]
        : scope?.kind === WAREHOUSE_SCOPE_MODE.MULTIPLE
          ? scope.warehouseIds
          : undefined;
    const items = await this.prisma.warehouses.findMany({
      where: {
        status: STATUS.ACTIVE,
        ...(scopedIds ? { id: { in: [...scopedIds] } } : {}),
      },
      orderBy: { created_at: SORT_ORDER.DESC },
    });
    return items.map(mapWarehouseToCamelCase);
  }

  async findOneWarehouse(id: number) {
    const item = await this.prisma.warehouses.findFirst({
      where: { id: BigInt(id), status: STATUS.ACTIVE },
    });
    if (!item) throw new NotFoundException(`Warehouse #${id} not found`);
    return mapWarehouseToCamelCase(item);
  }

  async createWarehouse(dto: CreateWarehouseDto, userId?: number) {
    const exist = await this.prisma.warehouses.findUnique({
      where: { code: dto.code },
    });
    if (exist)
      throw new BadRequestException(
        `Warehouse code '${dto.code}' already exists`,
      );

    const actorId = masterDataActorId(this.prisma, userId);
    const data: any = {
      code: dto.code,
      name: dto.name,
      address: dto.address,
      status: dto.status || STATUS.ACTIVE,
      created_by: actorId,
      updated_by: actorId,
    };

    const created = await this.prisma.withActor(actorId, (tx) =>
      tx.warehouses.create({ data }),
    );
    return mapWarehouseToCamelCase(created);
  }

  async updateWarehouse(id: number, dto: UpdateWarehouseDto, userId?: number) {
    await this.findOneWarehouse(id);
    const actorId = masterDataActorId(this.prisma, userId);
    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.warehouses.update({
        where: { id: BigInt(id) },
        data: { name: dto.name, address: dto.address, updated_by: actorId },
      }),
    );
    return mapWarehouseToCamelCase(updated);
  }

  async deactivateWarehouse(id: number, userId?: number) {
    const actorId = masterDataActorId(this.prisma, userId);
    const warehouseId = BigInt(id);
    const updated = await this.prisma.withActor(actorId, async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`wms-operations:${warehouseId}`}, 0))::text`;
      await tx.$queryRaw`SELECT id FROM warehouses WHERE id = ${warehouseId} FOR UPDATE`;
      const warehouse = await tx.warehouses.findUnique({
        where: { id: warehouseId },
      });
      if (!warehouse || warehouse.status !== STATUS.ACTIVE)
        throw new NotFoundException(
          'Kho không tồn tại hoặc đã ngừng hoạt động',
        );
      const stock = await tx.inventory.findFirst({
        where: {
          warehouse_id: warehouseId,
          OR: [
            { qty_on_hand: { gt: 0 } },
            { qty_reserved: { gt: 0 } },
            { reservations: { some: { status: STATUS.ACTIVE } } },
          ],
        },
        select: { id: true },
      });
      if (stock)
        throw new BadRequestException(
          'Không thể vô hiệu hoá kho còn tồn hàng hoặc hàng đang được giữ.',
        );
      const documents = await Promise.all([
        tx.receipts.count({
          where: {
            warehouse_id: warehouseId,
            status: { notIn: [STATUS.CONFIRMED, STATUS.CANCELLED] },
          },
        }),
        tx.movement_tasks.count({
          where: {
            OR: [
              { warehouse_id: warehouseId },
              { destination_warehouse_id: warehouseId },
            ],
            status: { notIn: [STATUS.CONFIRMED, STATUS.CANCELLED] },
          },
        }),
        tx.outbound_orders.count({
          where: {
            warehouse_id: warehouseId,
            status: { notIn: [STATUS.SHIPPED, STATUS.CANCELLED] },
          },
        }),
        tx.cycle_count_sessions.count({
          where: {
            warehouse_id: warehouseId,
            status: {
              notIn: [STATUS.COMPLETED, STATUS.CANCELLED, STATUS.REJECTED],
            },
          },
        }),
      ]);
      if (documents.some(Boolean))
        throw new BadRequestException(
          'Không thể vô hiệu hoá kho còn phiếu nhập, cất/chuyển hàng, đơn xuất hoặc kiểm kê chưa hoàn tất.',
        );
      return tx.warehouses.update({
        where: { id: warehouseId },
        data: { status: STATUS.INACTIVE, updated_by: actorId },
      });
    });
    return mapWarehouseToCamelCase(updated);
  }

  // ================= Locations (Hierarchy & Purpose) =================
  async findAllLocations(warehouseId?: number) {
    const scope = this.prisma.currentWarehouseScope();
    const scopedIds =
      scope?.kind === WAREHOUSE_SCOPE_MODE.SELECTED
        ? [scope.warehouseId]
        : scope?.kind === WAREHOUSE_SCOPE_MODE.MULTIPLE
          ? scope.warehouseIds
          : undefined;
    const requestedId =
      warehouseId === undefined ? undefined : BigInt(warehouseId);
    const allowedIds = scopedIds
      ? requestedId === undefined
        ? [...scopedIds]
        : scopedIds.filter((id) => id === requestedId)
      : requestedId === undefined
        ? undefined
        : [requestedId];

    const where: any = {
      is_active: true,
      warehouse: { status: STATUS.ACTIVE },
    };
    if (allowedIds) {
      where.warehouse_id = { in: allowedIds };
    }

    const items = await this.prisma.locations.findMany({
      where,
      include: {
        warehouse: true,
      },
      orderBy: { code: SORT_ORDER.ASC },
    });
    return items.map(mapLocationToCamelCase);
  }

  async findOneLocation(id: number) {
    const item = await this.prisma.locations.findFirst({
      where: {
        id: BigInt(id),
        is_active: true,
        warehouse: { status: STATUS.ACTIVE },
      },
      include: { warehouse: true },
    });
    if (!item) throw new NotFoundException(`Location #${id} not found`);
    return mapLocationToCamelCase(item);
  }

  async findLocationTree(warehouseId: number) {
    await this.findOneWarehouse(warehouseId);
    const locations = await this.prisma.locations.findMany({
      where: {
        warehouse_id: BigInt(warehouseId),
        is_active: true,
      },
      orderBy: { code: SORT_ORDER.ASC },
    });
    const nodes = new Map<number, ReturnType<typeof mapLocationToCamelCase>>();
    for (const location of locations) {
      const node = mapLocationToCamelCase(location);
      node.children = [];
      nodes.set(node.id, node);
    }
    const roots: ReturnType<typeof mapLocationToCamelCase>[] = [];
    for (const node of nodes.values()) {
      if (node.parentId === null) roots.push(node);
      else nodes.get(node.parentId)?.children?.push(node);
    }
    return roots;
  }

  async createLocation(dto: CreateLocationDto, userId?: number) {
    await this.findOneWarehouse(dto.warehouseId);
    const parent = dto.parentId
      ? await this.prisma.locations.findFirst({
          where: {
            id: BigInt(dto.parentId),
            warehouse_id: BigInt(dto.warehouseId),
            is_active: true,
          },
        })
      : null;

    if (
      (!parent && (dto.parentId || dto.locationType !== LOCATION_TYPE.ZONE)) ||
      (parent && LOCATION_CHILD_TYPE[parent.location_type] !== dto.locationType)
    ) {
      throw new BadRequestException('Cấp vị trí hoặc kho cha không hợp lệ.');
    }
    if (
      NON_PICKABLE_LOCATION_PURPOSES.includes(dto.purpose) &&
      dto.isPickable !== false
    ) {
      throw new BadRequestException(
        'Vị trí kiểm định hoặc hàng hỏng không cho phép lấy hàng.',
      );
    }
    const exist = await this.prisma.locations.findFirst({
      where: {
        warehouse_id: BigInt(dto.warehouseId),
        code: dto.code,
      },
    });
    if (exist)
      throw new BadRequestException(
        `Location code '${dto.code}' already exists in warehouse #${dto.warehouseId}`,
      );

    const actorId = masterDataActorId(this.prisma, userId);
    const data: any = {
      warehouse_id: BigInt(dto.warehouseId),
      parent_id: dto.parentId ? BigInt(dto.parentId) : null,
      location_type: dto.locationType,
      code: dto.code,
      purpose: dto.purpose || LOCATION_PURPOSE.STORAGE,
      max_weight: dto.maxWeight,
      max_volume: dto.maxVolume,
      is_pickable: dto.isPickable ?? true,
      can_putaway: dto.canPutaway ?? true,
      can_store: dto.canStore ?? true,
      created_by: actorId,
      updated_by: actorId,
    };

    const created = await this.prisma.withActor(actorId, (tx) =>
      tx.locations.create({
        data,
        include: { warehouse: true },
      }),
    );
    return mapLocationToCamelCase(created);
  }

  async updateLocation(id: number, dto: UpdateLocationDto, userId?: number) {
    const current = await this.findOneLocation(id);
    if (dto.code && dto.code !== current.code) {
      const duplicate = await this.prisma.locations.findFirst({
        where: { warehouse_id: BigInt(current.warehouseId), code: dto.code },
      });
      if (duplicate)
        throw new BadRequestException(
          `Location code '${dto.code}' already exists`,
        );
    }
    if (
      NON_PICKABLE_LOCATION_PURPOSES.includes(dto.purpose ?? current.purpose) &&
      (dto.isPickable ?? current.isPickable)
    ) {
      throw new BadRequestException(
        'Vị trí kiểm định hoặc hàng hỏng không cho phép lấy hàng.',
      );
    }
    const actorId = masterDataActorId(this.prisma, userId);
    const updated = await this.prisma.withActor(actorId, async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`wms-operations:${current.warehouseId}`}, 0))::text`;
      await tx.$queryRaw`SELECT id FROM locations WHERE id = ${BigInt(id)} FOR UPDATE`;
      const updated = await tx.locations.update({
        where: { id: BigInt(id) },
        data: {
          code: dto.code,
          purpose: dto.purpose,
          max_weight: dto.maxWeight,
          max_volume: dto.maxVolume,
          is_pickable: dto.isPickable,
          can_putaway: dto.canPutaway,
          can_store: dto.canStore,
          updated_by: actorId,
        },
        include: { warehouse: true },
      });
      const stock = await tx.inventory.findFirst({
        where: { location_id: BigInt(id), qty_on_hand: { gt: 0 } },
      });
      if (stock)
        await assertBinCapacity(
          tx,
          BigInt(id),
          stock.sku_id,
          new Prisma.Decimal(0),
        );
      return updated;
    });
    return mapLocationToCamelCase(updated);
  }

  async deactivateLocation(id: number, userId?: number) {
    await this.findOneLocation(id);
    const activeChild = await this.prisma.locations.findFirst({
      where: { parent_id: BigInt(id), is_active: true },
    });
    if (activeChild)
      throw new BadRequestException('Hãy vô hiệu hoá các vị trí con trước.');
    const stock = await this.prisma.inventory.findFirst({
      where: {
        location_id: BigInt(id),
        OR: [
          { qty_on_hand: { gt: 0 } },
          { qty_reserved: { gt: 0 } },
          { reservations: { some: { status: STATUS.ACTIVE } } },
        ],
      },
      select: { id: true },
    });
    if (stock)
      throw new BadRequestException(
        'Không thể vô hiệu hoá vị trí còn tồn hàng hoặc hàng đang được giữ.',
      );
    const actorId = masterDataActorId(this.prisma, userId);
    const updated = await this.prisma.withActor(actorId, (tx) =>
      tx.locations.update({
        where: { id: BigInt(id) },
        data: { is_active: false, updated_by: actorId },
        include: { warehouse: true },
      }),
    );
    return mapLocationToCamelCase(updated);
  }
}
