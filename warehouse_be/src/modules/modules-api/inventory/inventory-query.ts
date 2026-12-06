import { Prisma } from '@prisma/client';
import { PERMISSION } from '../../../common/constant/permission.constant';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { listWarehouseFilter } from '../operations/warehouse-scope';
import { QueryInventoryDto } from './dto/query-inventory.dto';

export interface InventoryReadAccess {
  sku: null | bigint[];
  location: null | bigint[];
}

export interface InventoryReader {
  user?: {
    user_roles?: Array<{
      warehouse_id: bigint | null;
      role: { role_permissions: Array<{ permission: { code: string } }> };
    }>;
  };
}

export function inventoryReadAccess(
  request?: InventoryReader,
): InventoryReadAccess {
  const scopes = (permission: string) => {
    const assignments = (request?.user?.user_roles ?? []).filter((assignment) =>
      assignment.role.role_permissions.some(
        (entry) => entry.permission.code === permission,
      ),
    );
    return assignments.some((assignment) => assignment.warehouse_id === null)
      ? null
      : assignments.flatMap((assignment) =>
          assignment.warehouse_id === null ? [] : [assignment.warehouse_id],
        );
  };
  return {
    sku: scopes(PERMISSION.SKU.READ),
    location: scopes(PERMISSION.LOCATION.READ),
  };
}

export const canReadReference = (ids: null | bigint[], warehouseId: bigint) =>
  ids === null || ids.includes(warehouseId);

const referenceFilter = (ids: null | bigint[]): Prisma.inventoryWhereInput =>
  ids === null ? {} : { warehouse_id: { in: ids } };

/** Business dates use Vietnam's calendar, independently of server/browser timezone. */
export function inventoryDates(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value;
  const today = new Date(
    `${value('year')}-${value('month')}-${value('day')}T00:00:00Z`,
  );
  const warning = new Date(today);
  warning.setUTCDate(warning.getUTCDate() + 7);
  return { today, warning };
}

export function expiryFilter(
  expiry: QueryInventoryDto['expiry'],
  dates = inventoryDates(),
): Prisma.inventoryWhereInput {
  switch (expiry) {
    case 'expired':
      return { lot: { expiry_date: { lt: dates.today } } };
    case 'near':
      return { lot: { expiry_date: { gte: dates.today, lte: dates.warning } } };
    case 'valid':
      return { lot: { expiry_date: { gt: dates.warning } } };
    case 'untracked':
      return { OR: [{ lot_id: null }, { lot: { expiry_date: null } }] };
    default:
      return {};
  }
}

export function inventoryWhere(
  prisma: PrismaService,
  query: QueryInventoryDto,
  access: InventoryReadAccess = { sku: [], location: [] },
  dates = inventoryDates(),
): Prisma.inventoryWhereInput {
  const where: Prisma.inventoryWhereInput = {
    ...listWarehouseFilter(prisma, query.warehouseId),
    ...(query.locationId ? { location_id: BigInt(query.locationId) } : {}),
    ...(query.skuId ? { sku_id: BigInt(query.skuId) } : {}),
    ...expiryFilter(query.expiry, dates),
  };
  const and: Prisma.inventoryWhereInput[] = [];
  if (query.stock === 'empty') and.push({ qty_on_hand: { lte: 0 } });
  if (query.stock === 'low')
    and.push({ qty_on_hand: { gt: 0 }, qty_available: { lte: 0 } });
  if (query.stock === 'normal')
    and.push({ qty_on_hand: { gt: 0 }, qty_available: { gt: 0 } });
  if (query.category)
    and.push({
      ...referenceFilter(access.sku),
      sku:
        query.category === '__none__'
          ? { category_id: null }
          : { category: { name: query.category } },
    });
  const search = query.search?.trim();
  if (search) {
    const contains = { contains: search, mode: Prisma.QueryMode.insensitive };
    and.push({
      OR: [
        { lot: { lot_no: contains } },
        {
          ...referenceFilter(access.sku),
          sku: {
            OR: [
              { sku_code: contains },
              { name: contains },
              { category: { name: contains } },
            ],
          },
        },
        {
          ...referenceFilter(access.location),
          location: { OR: [{ code: contains }, { full_path: contains }] },
        },
      ],
    });
  }
  if (and.length) where.AND = and;
  return where;
}
