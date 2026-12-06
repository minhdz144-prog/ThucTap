import { WAREHOUSE_SCOPE_MODE } from '../../../common/constant';
import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../modules-system/prisma/prisma.service';

export function assertWarehouseScope(
  prisma: PrismaService,
  warehouseId: bigint,
) {
  const scope = prisma.currentWarehouseScope();
  if (
    (scope?.kind === WAREHOUSE_SCOPE_MODE.SELECTED &&
      scope.warehouseId !== warehouseId) ||
    (scope?.kind === WAREHOUSE_SCOPE_MODE.MULTIPLE &&
      !scope.warehouseIds.includes(warehouseId))
  ) {
    throw new ForbiddenException('Không có quyền trên kho của chứng từ');
  }
}

// List queries may aggregate only the warehouses authorized by the guard.
export function listWarehouseFilter(
  prisma: PrismaService,
  warehouseId?: number | string,
) {
  if (warehouseId !== undefined) {
    assertWarehouseScope(prisma, BigInt(warehouseId));
    return { warehouse_id: BigInt(warehouseId) };
  }
  const scope = prisma.currentWarehouseScope();
  if (scope?.kind === WAREHOUSE_SCOPE_MODE.GLOBAL) return {};
  if (scope?.kind === WAREHOUSE_SCOPE_MODE.SELECTED)
    return { warehouse_id: scope.warehouseId };
  if (scope?.kind === WAREHOUSE_SCOPE_MODE.MULTIPLE)
    return { warehouse_id: { in: [...scope.warehouseIds] } };
  throw new ForbiddenException('Thiếu phạm vi quyền truy cập kho');
}
export function listWarehouseSql(
  prisma: PrismaService,
  warehouseId?: number | string,
  column: 'warehouse_id' | 'i.warehouse_id' = 'warehouse_id',
) {
  const filter = listWarehouseFilter(prisma, warehouseId);
  const field = Prisma.raw(column);
  if (!filter.warehouse_id) return Prisma.sql`TRUE`;
  if (typeof filter.warehouse_id === 'bigint')
    return Prisma.sql`${field} = ${filter.warehouse_id}`;
  const ids = filter.warehouse_id.in;
  return ids.length
    ? Prisma.sql`${field} IN (${Prisma.join(ids)})`
    : Prisma.sql`FALSE`;
}
