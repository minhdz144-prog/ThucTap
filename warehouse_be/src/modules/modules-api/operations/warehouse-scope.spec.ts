import { ForbiddenException } from '@nestjs/common';
import { WAREHOUSE_SCOPE_MODE as MODE } from '../../../common/constant';
import { listWarehouseFilter, listWarehouseSql } from './warehouse-scope';
import { PrismaService } from '../../modules-system/prisma/prisma.service';

const prisma = (scope?: unknown) =>
  ({ currentWarehouseScope: () => scope }) as PrismaService;
describe('authorized aggregate warehouse queries', () => {
  it('supports global, selected, multiple and empty scopes without broadening access', () => {
    expect(listWarehouseFilter(prisma({ kind: MODE.GLOBAL }))).toEqual({});
    expect(
      listWarehouseFilter(prisma({ kind: MODE.SELECTED, warehouseId: 2n })),
    ).toEqual({ warehouse_id: 2n });
    expect(
      listWarehouseFilter(
        prisma({ kind: MODE.MULTIPLE, warehouseIds: [2n, 7n] }),
      ),
    ).toEqual({ warehouse_id: { in: [2n, 7n] } });
    expect(
      listWarehouseFilter(prisma({ kind: MODE.MULTIPLE, warehouseIds: [] })),
    ).toEqual({ warehouse_id: { in: [] } });
    expect(() => listWarehouseFilter(prisma())).toThrow(ForbiddenException);
    expect(() =>
      listWarehouseFilter(
        prisma({ kind: MODE.MULTIPLE, warehouseIds: [2n] }),
        7,
      ),
    ).toThrow(ForbiddenException);
  });
  it('binds SQL warehouse IDs and uses FALSE for empty authorized scope', () => {
    const sql = listWarehouseSql(
      prisma({ kind: MODE.MULTIPLE, warehouseIds: [2n, 7n] }),
      undefined,
      'i.warehouse_id',
    );
    expect(sql.values).toEqual([2n, 7n]);
    expect(sql.text).toContain('i.warehouse_id IN');
    expect(
      listWarehouseSql(prisma({ kind: MODE.MULTIPLE, warehouseIds: [] })).text,
    ).toBe('FALSE');
    expect(listWarehouseSql(prisma({ kind: MODE.GLOBAL })).text).toBe('TRUE');
  });
});
