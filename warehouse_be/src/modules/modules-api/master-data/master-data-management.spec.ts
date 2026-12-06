import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { CategoriesService } from './categories/categories.service';
import { WarehousesService } from './warehouses/warehouses.service';

describe('Master Data deactivation and location tree', () => {
  it('deactivates a category through an update and excludes inactive rows from the list', async () => {
    const category = { id: 1n, code: 'VEG', name: 'Rau', status: 'ACTIVE' };
    const update = jest
      .fn()
      .mockResolvedValue({ ...category, status: 'INACTIVE' });
    const findUnique = jest.fn().mockResolvedValue(category);
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      categories: { findUnique, findMany },
      currentActorId: jest.fn().mockReturnValue(1000n),
      withActor: jest
        .fn()
        .mockImplementation(
          async (
            _actor: bigint,
            callback: (tx: {
              categories: { update: typeof update };
            }) => Promise<unknown>,
          ) => callback({ categories: { update } }),
        ),
    } as unknown as PrismaService;
    const service = new CategoriesService(prisma);

    const result = await service.deactivateCategory(1);
    await service.findAllCategories();

    expect(result.status).toBe('INACTIVE');
    expect(update).toHaveBeenCalledWith({
      where: { id: 1n },
      data: { status: 'INACTIVE', updated_by: 1000n },
    });
    expect(findMany).toHaveBeenCalledWith({
      where: { status: 'ACTIVE' },
      orderBy: { created_at: 'desc' },
    });
  });

  it('returns all four location levels including BIN', async () => {
    const warehouse = { id: 1n, code: 'WH01', name: 'Kho', status: 'ACTIVE' };
    const locations = [
      { id: 1n, parent_id: null, location_type: 'ZONE', code: 'Z' },
      { id: 2n, parent_id: 1n, location_type: 'AISLE', code: 'A' },
      { id: 3n, parent_id: 2n, location_type: 'RACK', code: 'R' },
      { id: 4n, parent_id: 3n, location_type: 'BIN', code: 'B' },
    ].map((item) => ({ ...item, warehouse_id: 1n, is_active: true }));
    const findMany = jest.fn().mockResolvedValue(locations);
    const prisma = {
      warehouses: { findFirst: jest.fn().mockResolvedValue(warehouse) },
      locations: { findMany },
    } as unknown as PrismaService;
    const service = new WarehousesService(prisma);

    const tree = await service.findLocationTree(1);

    expect(tree[0].children?.[0].children?.[0].children?.[0].locationType).toBe(
      'BIN',
    );
    expect(findMany).toHaveBeenCalledWith({
      where: { warehouse_id: 1n, is_active: true },
      orderBy: { code: 'asc' },
    });
  });

  it('deactivates a UoM without removing the row', async () => {
    const uom = { id: 2n, code: 'KG', name: 'Kilogram', is_active: true };
    const update = jest.fn().mockResolvedValue({ ...uom, is_active: false });
    const prisma = {
      uoms: { findFirst: jest.fn().mockResolvedValue(uom) },
      currentActorId: jest.fn().mockReturnValue(1000n),
      withActor: jest
        .fn()
        .mockImplementation(
          async (
            _actor: bigint,
            callback: (tx: {
              uoms: { update: typeof update };
            }) => Promise<unknown>,
          ) => callback({ uoms: { update } }),
        ),
    } as unknown as PrismaService;
    const service = new CategoriesService(prisma);

    const result = await service.deactivateUom(2);

    expect(result.isActive).toBe(false);
    expect(update).toHaveBeenCalledWith({
      where: { id: 2n },
      data: { is_active: false, updated_by: 1000n },
    });
  });

  it('requires child locations to be deactivated before their parent', async () => {
    const prisma = {
      locations: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({ id: 1n, warehouse_id: 1n, is_active: true })
          .mockResolvedValueOnce({ id: 2n, parent_id: 1n, is_active: true }),
      },
      withActor: jest.fn(),
    } as unknown as PrismaService;
    const service = new WarehousesService(prisma);

    await expect(service.deactivateLocation(1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.withActor).not.toHaveBeenCalled();
  });

  it('does not deactivate a warehouse containing stock', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      warehouses: {
        findUnique: jest.fn().mockResolvedValue({ id: 1n, status: 'ACTIVE' }),
        update: jest.fn(),
      },
      inventory: { findFirst: jest.fn().mockResolvedValue({ id: 2n }) },
    };
    const prisma = {
      currentActorId: jest.fn().mockReturnValue(1001n),
      withActor: jest.fn(async (_actor, fn) => fn(tx)),
    } as unknown as PrismaService;
    const service = new WarehousesService(prisma);
    await expect(service.deactivateWarehouse(1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(tx.warehouses.update).not.toHaveBeenCalled();
  });
});
