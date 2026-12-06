import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { InventoryLedgerService } from './inventory-ledger.service';
import { InventoryService } from './inventory.service';

describe('InventoryService', () => {
  let service: InventoryService;
  let prisma: any;
  let tx: any;

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      cycle_count_location_locks: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      inventory: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      inventory_reservations: {
        create: jest.fn(),
      },
      reference_types: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ code: 'ADJUSTMENT', is_active: true }),
      },
    };
    prisma = {
      inventory: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn(),
      },
      currentActorId: jest.fn().mockReturnValue(10n),
      currentWarehouseScope: () => ({ kind: 'global' }),
      withActor: jest.fn((_actorId, op) => op(tx)),
    };
    tx.inventory.findUniqueOrThrow = tx.inventory.findUnique;
    service = new InventoryService(prisma, new InventoryLedgerService(prisma));
  });

  describe('createReservation', () => {
    const dto = {
      inventoryId: 1,
      quantity: 5,
      referenceTypeId: 2,
      referenceId: 'REF-100',
    };

    it('creates reservation successfully when stock is available', async () => {
      tx.inventory.findUnique.mockResolvedValue({
        id: 1,
        location_id: 3n,
        warehouse_id: 1n,
        lot_id: null,
        sku: { status: 'ACTIVE', is_expiry_tracked: false },
        lot: null,
        location: {
          is_active: true,
          is_pickable: true,
          location_type: 'BIN',
          purpose: 'STORAGE',
        },
        qty_on_hand: 20,
        qty_reserved: 5,
        version: 1,
      });
      tx.inventory.update.mockResolvedValue({
        id: 1,
        qty_reserved: 10,
        version: 2,
      });
      const createdReservation = {
        id: 100n,
        inventory_id: 1,
        reference_type_id: 2n,
        reference_id: 'REF-100',
        quantity: 5,
        status: 'ACTIVE',
        created_by: 10n,
        updated_by: 10n,
      };
      tx.inventory_reservations.create.mockResolvedValue(createdReservation);

      const result = await service.createReservation(dto);

      expect(result).toEqual(createdReservation);
      expect(tx.inventory.update).toHaveBeenCalledWith({
        where: { id: 1, version: 1 },
        data: {
          qty_reserved: new Prisma.Decimal(10),
          version: { increment: 1 },
        },
      });
    });

    it('throws NotFoundException when inventory record is not found', async () => {
      tx.inventory.findUnique.mockResolvedValue(null);

      await expect(service.createReservation(dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws ConflictException when requested quantity exceeds available stock', async () => {
      tx.inventory.findUnique.mockResolvedValue({
        id: 1,
        location_id: 3n,
        warehouse_id: 1n,
        lot_id: null,
        sku: { status: 'ACTIVE', is_expiry_tracked: false },
        lot: null,
        location: {
          is_active: true,
          is_pickable: true,
          location_type: 'BIN',
          purpose: 'STORAGE',
        },
        qty_on_hand: 10,
        qty_reserved: 8,
        version: 1,
      });

      await expect(service.createReservation(dto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('does not reserve inventory in a location locked by a cycle count', async () => {
      tx.inventory.findUnique.mockResolvedValue({
        id: 1,
        location_id: 3n,
        warehouse_id: 1n,
        lot_id: null,
        sku: { status: 'ACTIVE', is_expiry_tracked: false },
        lot: null,
        location: {
          is_active: true,
          is_pickable: true,
          location_type: 'BIN',
          purpose: 'STORAGE',
        },
        qty_on_hand: 20,
        qty_reserved: 5,
        version: 1,
      });
      tx.cycle_count_location_locks.findMany.mockResolvedValue([
        { location_id: 3n },
      ]);

      await expect(service.createReservation(dto)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.inventory.update).not.toHaveBeenCalled();
    });

    it('throws ConflictException (409) when version mismatch causes Prisma P2025 error', async () => {
      tx.inventory.findUnique.mockResolvedValue({
        id: 1,
        location_id: 3n,
        warehouse_id: 1n,
        lot_id: null,
        sku: { status: 'ACTIVE', is_expiry_tracked: false },
        lot: null,
        location: {
          is_active: true,
          is_pickable: true,
          location_type: 'BIN',
          purpose: 'STORAGE',
        },
        qty_on_hand: 20,
        qty_reserved: 5,
        version: 1,
      });
      const p2025Error = new Prisma.PrismaClientKnownRequestError(
        'An operation failed because it depends on one or more records that were required but not found.',
        {
          code: 'P2025',
          clientVersion: '6.16.1',
        },
      );
      tx.inventory.update.mockRejectedValue(p2025Error);

      await expect(service.createReservation(dto)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('findAll', () => {
    it('queries inventory with BigInt-converted filters and returns paginated result', async () => {
      const mockItems = [
        {
          id: 1n,
          warehouse_id: 1n,
          location_id: 1024n,
          sku_id: 2001n,
          qty_on_hand: 100,
          qty_reserved: 10,
          qty_available: 90,
          lot: null,
        },
      ];
      prisma.inventory.findMany.mockResolvedValue(mockItems);
      prisma.inventory.count.mockResolvedValue(1);

      const query = {
        warehouseId: 1,
        locationId: 1024,
        skuId: 2001,
        page: 1,
        pageSize: 10,
      };

      const result = await service.findAll(query);

      expect(prisma.inventory.findMany).toHaveBeenCalledWith({
        where: {
          warehouse_id: 1n,
          location_id: 1024n,
          sku_id: 2001n,
        },
        skip: 0,
        take: 10,
        include: { lot: true },
        orderBy: [{ updated_at: 'desc' }, { id: 'desc' }],
      });
      expect(prisma.inventory.count).toHaveBeenCalledWith({
        where: {
          warehouse_id: 1n,
          location_id: 1024n,
          sku_id: 2001n,
        },
      });
      expect(result).toEqual({
        items: mockItems,
        pagination: {
          page: 1,
          pageSize: 10,
          total: 1,
          totalPages: 1,
        },
      });
    });

    it('returns empty result when non-existent location matches 0 items', async () => {
      prisma.inventory.findMany.mockResolvedValue([]);
      prisma.inventory.count.mockResolvedValue(0);

      const result = await service.findAll({
        warehouseId: 1,
        locationId: 9999,
        page: 1,
        pageSize: 10,
      });

      expect(result.items).toEqual([]);
      expect(result.pagination.total).toBe(0);
      expect(result.pagination.totalPages).toBe(0);
    });
  });

  describe('findOne', () => {
    it('returns inventory record when found', async () => {
      const mockRecord = {
        id: 1n,
        warehouse_id: 1n,
        sku: {
          id: 4n,
          sku_code: 'CUB-CR-001',
          name: 'Cà rốt Đà Lạt',
          sku_uoms: [{ uom: { code: 'KG', name: 'Kilogram' } }],
        },
        location: {
          id: 8n,
          code: 'A02-R02-B02',
          full_path: 'WH01/ZONE-B/AISLE-B/RACK-B/A02-R02-B02',
        },
        lot: null,
        reservations: [],
      };
      prisma.inventory.findUnique.mockResolvedValue(mockRecord);

      const result = await service.findOne(1);
      expect(prisma.inventory.findUnique).toHaveBeenCalledWith({
        where: { id: 1n },
        include: {
          sku: {
            include: {
              sku_uoms: {
                where: { is_base: true, is_active: true },
                select: { uom: { select: { code: true, name: true } } },
              },
            },
          },
          location: true,
          lot: true,
          reservations: { orderBy: { reserved_at: 'desc' } },
        },
      });
      expect(result).toBe(mockRecord);
      expect(result).toMatchObject({
        sku: { name: 'Cà rốt Đà Lạt', sku_uoms: [{ uom: { code: 'KG' } }] },
        location: { code: 'A02-R02-B02' },
      });
    });

    it('throws NotFoundException when record is not found', async () => {
      prisma.inventory.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });
});
