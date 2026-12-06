import { ForbiddenException } from '@nestjs/common';

import { PrismaService } from '../../modules/modules-system/prisma/prisma.service';
import {
  PositiveIntegerStringDto,
  validateForAuthorization,
} from '../validation';

interface ScopedResourceRequest {
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: {
    allocations?: Array<{ inventoryId?: unknown }>;
    picks?: Array<{ inventoryId?: unknown }>;
    inventoryId?: unknown;
    inventory_id?: unknown;
    destinationWarehouseId?: unknown;
  };
}

export class ResourceWarehouseResolver {
  constructor(private readonly prisma: PrismaService) {}
  async resolve(
    request: ScopedResourceRequest,
    pathname: string,
    isInventoryList: boolean,
    globalAssignment: boolean,
    warehouseIds: bigint[],
    addResolvedWarehouse: (id: bigint) => void,
  ) {
    if (request.params?.id && /^\d+$/.test(request.params.id)) {
      validateForAuthorization(
        PositiveIntegerStringDto,
        { value: request.params.id },
        'Invalid resource ID',
      );
    }
    if (
      request.params?.id &&
      /^\/api\/(outbound\/(orders|pick-tasks|packages)|inbound\/(receipts|putaway\/tasks))\/\d+(\/.*)?$/.test(
        pathname,
      )
    ) {
      const { value } = validateForAuthorization(
        PositiveIntegerStringDto,
        { value: request.params.id },
        'Invalid document',
      );
      const id = BigInt(value);
      let warehouse: bigint | undefined;
      if (pathname.startsWith('/api/outbound/orders/'))
        warehouse = (
          await this.prisma.outbound_orders.findUnique({
            where: { id },
            select: { warehouse_id: true },
          })
        )?.warehouse_id;
      else if (pathname.startsWith('/api/outbound/pick-tasks/'))
        warehouse = (
          await this.prisma.pick_tasks.findUnique({
            where: { id },
            select: { order: { select: { warehouse_id: true } } },
          })
        )?.order.warehouse_id;
      else if (pathname.startsWith('/api/outbound/packages/'))
        warehouse = (
          await this.prisma.outbound_packages.findUnique({
            where: { id },
            select: { order: { select: { warehouse_id: true } } },
          })
        )?.order.warehouse_id;
      else if (pathname.startsWith('/api/inbound/receipts/'))
        warehouse = (
          await this.prisma.receipts.findUnique({
            where: { id },
            select: { warehouse_id: true },
          })
        )?.warehouse_id;
      else
        warehouse = (
          await this.prisma.movement_tasks.findUnique({
            where: { id },
            select: { warehouse_id: true },
          })
        )?.warehouse_id;
      if (warehouse !== undefined) addResolvedWarehouse(warehouse);
      else if (!globalAssignment && warehouseIds.length === 0)
        throw new ForbiddenException('Warehouse access denied');
    }
    if (
      pathname.startsWith('/api/master-data/warehouses/') &&
      request.params?.id &&
      !pathname.endsWith('/location-tree')
    ) {
      const { value: id } = validateForAuthorization(
        PositiveIntegerStringDto,
        { value: String(request.params.id) },
        'Invalid warehouse',
      );
      addResolvedWarehouse(BigInt(id));
    }
    if (pathname.endsWith('/location-tree') && request.params?.id) {
      const { value: id } = validateForAuthorization(
        PositiveIntegerStringDto,
        { value: String(request.params.id) },
        'Invalid warehouse',
      );
      addResolvedWarehouse(BigInt(id));
    }

    const rawLocationId =
      request.query?.locationId ?? request.query?.location_id;
    if (isInventoryList && rawLocationId) {
      const { value: locationId } = validateForAuthorization(
        PositiveIntegerStringDto,
        { value: String(rawLocationId) },
        'Invalid location',
      );
      const location = await this.prisma.locations.findUnique({
        where: { id: BigInt(locationId) },
        select: { warehouse_id: true },
      });
      if (location) {
        if (
          warehouseIds.some(
            (id) => String(id) !== String(location.warehouse_id),
          )
        ) {
          throw new ForbiddenException('Warehouse access denied');
        }
        addResolvedWarehouse(location.warehouse_id);
      }
    }
    if (request.params?.id && /^\/api\/inventory\/\d+$/.test(pathname)) {
      const inventory = await this.prisma.inventory.findUnique({
        where: { id: BigInt(request.params.id) },
        select: { warehouse_id: true },
      });
      if (!inventory) {
        if (!globalAssignment) {
          throw new ForbiddenException('Warehouse access denied');
        }
      } else {
        addResolvedWarehouse(inventory.warehouse_id);
      }
    }
    if (
      request.params?.id &&
      /^\/api\/cycle-counts\/\d+(\/.*)?$/.test(pathname)
    ) {
      const session = await this.prisma.cycle_count_sessions.findUnique({
        where: { id: BigInt(request.params.id) },
        select: { warehouse_id: true },
      });
      if (session) {
        addResolvedWarehouse(session.warehouse_id);
      } else if (!globalAssignment) {
        throw new ForbiddenException('Warehouse access denied');
      }
    }
    const nestedInventoryIds = [
      ...(Array.isArray(request.body?.allocations)
        ? request.body.allocations
        : []),
      ...(Array.isArray(request.body?.picks) ? request.body.picks : []),
    ]
      .filter((entry) => entry?.inventoryId != null)
      .map((entry) => {
        const { value } = validateForAuthorization(
          PositiveIntegerStringDto,
          { value: String(entry.inventoryId) },
          'Invalid inventory',
        );
        return BigInt(value);
      });
    if (nestedInventoryIds.length) {
      const uniqueIds = [...new Set(nestedInventoryIds.map(String))].map(
        BigInt,
      );
      const inventories = await this.prisma.inventory.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true, warehouse_id: true },
      });
      if (inventories.length !== uniqueIds.length && !globalAssignment)
        throw new ForbiddenException('Inventory access denied');
      for (const inventory of inventories)
        addResolvedWarehouse(inventory.warehouse_id);
    }
    const rawInventoryId =
      request.body?.inventoryId ?? request.body?.inventory_id;
    if (rawInventoryId) {
      const { value: inventoryId } = validateForAuthorization(
        PositiveIntegerStringDto,
        { value: String(rawInventoryId) },
        'Invalid inventory',
      );
      const inventory = await this.prisma.inventory.findUnique({
        where: { id: BigInt(inventoryId) },
        select: { warehouse_id: true },
      });
      if (!inventory) {
        if (!globalAssignment) {
          throw new ForbiddenException('Warehouse access denied');
        }
      } else {
        if (
          warehouseIds.length > 0 &&
          warehouseIds.some(
            (id) => String(id) !== String(inventory.warehouse_id),
          )
        )
          throw new ForbiddenException('Warehouse access denied');
        addResolvedWarehouse(inventory.warehouse_id);
      }
    }
    if (request.params?.referenceId) {
      const reservations = await this.prisma.inventory_reservations.findMany({
        where: { reference_id: request.params.referenceId },
        select: { inventory: { select: { warehouse_id: true } } },
      });
      warehouseIds.push(
        ...reservations.map((row) => row.inventory.warehouse_id),
      );
    }
    if (
      request.params?.id &&
      /^\/api\/inventory\/outbound\/reservations\/\d+\/release$/.test(pathname)
    ) {
      const reservation = await this.prisma.inventory_reservations.findUnique({
        where: { id: BigInt(request.params.id) },
        select: { inventory: { select: { warehouse_id: true } } },
      });
      if (!reservation) throw new ForbiddenException('Warehouse access denied');
      addResolvedWarehouse(reservation.inventory.warehouse_id);
    }
    if (pathname.startsWith('/api/transfer/requests')) {
      const persisted = request.params?.id
        ? await this.prisma.movement_tasks.findUnique({
            where: { id: BigInt(request.params.id) },
            select: { warehouse_id: true, destination_warehouse_id: true },
          })
        : null;
      if (persisted) addResolvedWarehouse(persisted.warehouse_id);
      const destination =
        persisted?.destination_warehouse_id ??
        request.body?.destinationWarehouseId;
      if (destination != null) {
        const { value } = validateForAuthorization(
          PositiveIntegerStringDto,
          { value: String(destination) },
          'Invalid destination warehouse',
        );
        warehouseIds.push(BigInt(value));
      }
    }
  }
}
