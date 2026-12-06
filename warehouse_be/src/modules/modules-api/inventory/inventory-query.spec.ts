import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import {
  expiryFilter,
  inventoryDates,
  inventoryReadAccess,
  inventoryWhere,
} from './inventory-query';

describe('inventory read filters', () => {
  it('uses Vietnam midnight with inclusive seven-day near-expiry boundaries', () => {
    const dates = inventoryDates(new Date('2026-10-09T18:00:00Z'));
    expect(dates.today.toISOString()).toBe('2026-10-10T00:00:00.000Z');
    expect(dates.warning.toISOString()).toBe('2026-10-17T00:00:00.000Z');
    expect(expiryFilter('near', dates)).toEqual({
      lot: { expiry_date: { gte: dates.today, lte: dates.warning } },
    });
  });

  it('intersects warehouse authorization with filters instead of trusting client warehouseId', () => {
    const prisma = {
      currentWarehouseScope: () => ({ kind: 'selected', warehouseId: 2n }),
    } as unknown as PrismaService;
    expect(inventoryWhere(prisma, {})).toMatchObject({ warehouse_id: 2n });
    expect(() => inventoryWhere(prisma, { warehouseId: 3 })).toThrow(
      ForbiddenException,
    );
    expect(inventoryWhere(prisma, { stock: 'low' })).toMatchObject({
      AND: [{ qty_on_hand: { gt: 0 }, qty_available: { lte: 0 } }],
    });
  });

  it('keeps reference visibility scoped to assignments with the corresponding permission', () => {
    const request = {
      user: {
        user_roles: [
          {
            warehouse_id: 2n,
            role: { role_permissions: [{ permission: { code: 'SKU.READ' } }] },
          },
          {
            warehouse_id: 3n,
            role: {
              role_permissions: [{ permission: { code: 'LOCATION.READ' } }],
            },
          },
        ],
      },
    };
    expect(inventoryReadAccess(request)).toEqual({ sku: [2n], location: [3n] });
    expect(inventoryReadAccess()).toEqual({ sku: [], location: [] });
  });
});
