import {
  HTTP_METHOD,
  PERMISSION_KEY,
  PermissionCode,
  ROLES_KEY,
  ROLE_CODE,
  WAREHOUSE_SCOPE_MODE,
} from '../constant';

import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { PrismaService } from '../../modules/modules-system/prisma/prisma.service';
import {
  PositiveIntegerStringDto,
  validateForAuthorization,
} from '../validation';

import { WarehouseScope } from '../../modules/modules-system/request-context/request-context.types';

import { ResourceWarehouseResolver } from './resource-warehouse-resolver';
export class WarehouseAuthorizer {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}
  async authorize(context: ExecutionContext) {
    const permission =
      this.reflector.get<PermissionCode | string | string[]>(
        PERMISSION_KEY,
        context.getHandler(),
      ) ??
      this.reflector.get<PermissionCode | string | string[]>(
        PERMISSION_KEY,
        context.getClass(),
      );
    const requiredPermissions = Array.isArray(permission)
      ? permission
      : permission
        ? [permission]
        : [];
    const roles = this.reflector.get<string[]>(ROLES_KEY, context.getHandler());
    const request = context.switchToHttp().getRequest();
    const pathname = request.originalUrl?.split('?')[0] ?? '';
    const warehouseScoped =
      pathname.startsWith('/api/inventory') ||
      pathname.startsWith('/api/cycle-counts') ||
      pathname.startsWith('/api/master-data/locations') ||
      pathname.startsWith('/api/master-data/lookup/barcode/') ||
      pathname.startsWith('/api/inbound/receipts') ||
      pathname.startsWith('/api/inbound/putaway') ||
      pathname.startsWith('/api/transfer') ||
      pathname.startsWith('/api/operations/assignments') ||
      pathname.startsWith('/api/outbound') ||
      pathname.startsWith('/api/reports') ||
      (pathname.startsWith('/api/inbound/opening-stock') &&
        !pathname.endsWith('/warehouses'));

    const assignments = request.user?.user_roles ?? [];
    if (
      requiredPermissions.length === 0 &&
      !roles &&
      !request.originalUrl?.startsWith('/api/inventory')
    )
      return true;
    const allows = (
      assignment,
      targetWarehouseId: bigint | number | string | null,
    ) =>
      requiredPermissions.every((code) =>
        assignment.role.role_permissions.some(
          (entry) => entry.permission.code === code,
        ),
      ) &&
      (!roles || roles.includes(assignment.role.code)) &&
      (targetWarehouseId == null ||
        assignment.warehouse_id == null ||
        String(assignment.warehouse_id) === String(targetWarehouseId));
    const suppliedWarehouseIds = new Set<string>();
    for (const value of [
      request.body?.warehouseId,
      request.body?.warehouse_id,
      request.query?.warehouseId,
      request.query?.warehouse_id,
      request.params?.warehouseId,
      request.params?.warehouse_id,
      warehouseScoped ? request.headers?.['x-warehouse-id'] : undefined,
    ]) {
      if (value !== undefined && value !== null) {
        const { value: id } = validateForAuthorization(
          PositiveIntegerStringDto,
          { value: String(value) },
          'Invalid warehouse',
        );
        suppliedWarehouseIds.add(id);
      }
    }
    let warehouseIds: bigint[] = [...suppliedWarehouseIds].map(BigInt);
    if (suppliedWarehouseIds.size > 1)
      throw new ForbiddenException('Conflicting warehouse context');
    // Header-only list requests must reach the controller/service with the same filter.
    if (
      warehouseScoped &&
      warehouseIds.length === 1 &&
      (request.method === HTTP_METHOD.GET ||
        pathname.endsWith('/opening-stock/preview')) &&
      request.query?.warehouseId === undefined
    ) {
      // Express 5 exposes query through a getter; replace it with the validated snapshot.
      Object.defineProperty(request, 'query', {
        configurable: true,
        value: { ...request.query, warehouseId: warehouseIds[0].toString() },
      });
    }
    const addResolvedWarehouse = (warehouseId: bigint) => {
      if (
        suppliedWarehouseIds.size > 0 &&
        !suppliedWarehouseIds.has(warehouseId.toString())
      )
        throw new ForbiddenException(
          'Warehouse context does not match resource',
        );
      warehouseIds.push(warehouseId);
    };
    const isInventoryList =
      (pathname === '/api/inventory' ||
        pathname === '/api/inventory/summary' ||
        pathname === '/api/inventory/export') &&
      request.method === HTTP_METHOD.GET;
    const isLocationList =
      pathname === '/api/master-data/locations' &&
      request.method === HTTP_METHOD.GET;
    const isWarehouseCreate =
      pathname === '/api/master-data/warehouses' &&
      request.method === HTTP_METHOD.POST;
    const matchingAssignments = assignments.filter((assignment) =>
      allows(assignment, null),
    );
    const globalAssignment = matchingAssignments.some(
      (assignment) => assignment.warehouse_id == null,
    );

    if (
      pathname === '/api/master-data/warehouses' &&
      request.method === HTTP_METHOD.GET
    ) {
      const requestScope: WarehouseScope = globalAssignment
        ? { kind: WAREHOUSE_SCOPE_MODE.GLOBAL, warehouseIds: [] }
        : {
            kind: WAREHOUSE_SCOPE_MODE.MULTIPLE,
            warehouseIds: matchingAssignments
              .map((assignment) => assignment.warehouse_id)
              .filter((id): id is bigint => id != null),
          };
      request.authorizedWarehouseScope = requestScope;
    }

    if (isWarehouseCreate && !globalAssignment)
      throw new ForbiddenException('Global warehouse access required');
    await new ResourceWarehouseResolver(this.prisma).resolve(
      request,
      pathname,
      isInventoryList,
      globalAssignment,
      warehouseIds,
      addResolvedWarehouse,
    );
    warehouseIds = [...new Set(warehouseIds.map(String))].map(BigInt);
    if (
      warehouseIds.length > 0 &&
      !warehouseIds.every((target) =>
        matchingAssignments.some((assignment) => allows(assignment, target)),
      )
    )
      throw new ForbiddenException('Warehouse access denied');
    if (
      isInventoryList &&
      warehouseIds.length === 0 &&
      !globalAssignment &&
      (request.query?.locationId || request.query?.location_id)
    ) {
      throw new ForbiddenException('Warehouse filter required');
    }
    if (
      ((pathname.startsWith('/api/inventory') && !isInventoryList) ||
        (pathname.startsWith('/api/master-data/locations') &&
          !isLocationList)) &&
      warehouseIds.length === 0 &&
      !request.params?.referenceId &&
      !globalAssignment
    )
      throw new ForbiddenException('Warehouse context required');
    if (
      (pathname.startsWith('/api/users') ||
        pathname.startsWith('/api/roles')) &&
      !assignments.some(
        (assignment) =>
          assignment.role.code === ROLE_CODE.ADMIN &&
          assignment.warehouse_id == null,
      )
    ) {
      throw new ForbiddenException('Global administrator required');
    }
    const permitted =
      warehouseIds.length > 0
        ? warehouseIds.every((target) =>
            matchingAssignments.some((assignment) =>
              allows(assignment, target),
            ),
          )
        : matchingAssignments.length > 0;
    if (!permitted)
      throw new ForbiddenException(
        'Insufficient permission or warehouse access',
      );
    if (!request.authorizedWarehouseScope) {
      const scope: WarehouseScope =
        warehouseIds.length === 1
          ? {
              kind: WAREHOUSE_SCOPE_MODE.SELECTED,
              warehouseId: warehouseIds[0],
            }
          : globalAssignment
            ? { kind: WAREHOUSE_SCOPE_MODE.GLOBAL, warehouseIds: [] }
            : {
                kind: WAREHOUSE_SCOPE_MODE.MULTIPLE,
                warehouseIds: warehouseIds.length
                  ? warehouseIds
                  : matchingAssignments
                      .map((assignment) => assignment.warehouse_id)
                      .filter((id): id is bigint => id != null),
              };
      request.authorizedWarehouseScope = scope;
    }
    return true;
  }
}
