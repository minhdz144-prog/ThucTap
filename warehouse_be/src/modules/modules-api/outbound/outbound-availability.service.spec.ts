import { Prisma } from '@prisma/client';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OutboundService } from './outbound.service';
import { OperationsCoreService } from '../operations/operations-core.service';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { InventoryLedgerService } from '../inventory/inventory-ledger.service';
import { UomConversionService } from '../master-data/services/uom-conversion.service';
import { OutboundAvailabilityDto } from './dto/outbound-availability.dto';
import { NumericBoundaryValidationPipe } from '../../../common/validation/numeric-boundary.pipe';
import { PERMISSION, PERMISSION_KEY } from '../../../common/constant';
import { OutboundController } from './outbound.controller';

const decimal = (value: string) => new Prisma.Decimal(value);
function row(
  id: number,
  quantity: string,
  reserved = '0',
  expiry: string | null = '2099-12-31',
  purpose = 'STORAGE',
  blocked = false,
) {
  return {
    id: BigInt(id),
    warehouse_id: 2n,
    sku_id: 3n,
    location_id: BigInt(id),
    lot_id: BigInt(id),
    qty_on_hand: decimal(quantity),
    qty_reserved: decimal(reserved),
    created_at: new Date('2020-01-01'),
    is_blocked: blocked,
    sku: { status: 'ACTIVE', is_expiry_tracked: true },
    location: {
      is_active: true,
      is_pickable: true,
      purpose,
      code: `BIN-${id}`,
    },
    lot: {
      status: 'ACTIVE',
      expiry_date: expiry ? new Date(expiry) : null,
      first_received_at: null,
      lot_no: `LOT-${id}`,
    },
  };
}
function setup() {
  const prisma = {
    currentWarehouseScope: () => ({ kind: 'global' }),
    warehouses: {
      findUnique: jest.fn().mockResolvedValue({ id: 2n, status: 'ACTIVE' }),
    },
    skus: {
      findUnique: jest.fn().mockResolvedValue({
        id: 3n,
        status: 'ACTIVE',
        is_expiry_tracked: true,
      }),
    },
    sku_uoms: {
      findFirst: jest.fn().mockResolvedValue({ uom: { code: 'KG' } }),
    },
    inventory: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const core = new OperationsCoreService(
    prisma as unknown as PrismaService,
    {} as InventoryLedgerService,
    {} as UomConversionService,
  );
  return { prisma, core, service: new OutboundService(core) };
}
const query: OutboundAvailabilityDto = {
  warehouseId: '2',
  skuId: '3',
  deliveryDate: '2099-01-01T00:00:00Z',
  minimumShelfLifeDays: 2,
};

describe('Read-only outbound availability', () => {
  it('uses the allocation policy and subtracts reservations without floating point loss', async () => {
    const { prisma, service } = setup();
    prisma.inventory.findMany.mockResolvedValue([
      row(1, '8.0001', '1.0001'),
      row(2, '0.2'),
      row(3, '100', '0', '2000-01-01'),
      row(4, '100', '0', null),
      row(5, '100', '0', '2099-12-31', 'DAMAGED'),
      row(6, '100', '0', '2099-12-31', 'QC'),
      row(7, '100', '0', '2099-12-31', 'STORAGE', true),
      row(8, '100', '0', '2099-01-02'),
    ]);
    const availability = await service.availability(query);
    const plan = await service.plan(
      prisma as unknown as Prisma.TransactionClient,
      2n,
      [{ sku_id: 3n, target_quantity: decimal('10') }],
      new Date(query.deliveryDate!),
      2,
    );
    expect(availability.availableBase).toBe('7.2000');
    expect(plan.items[0].allocatedTotal).toBe(7.2);
    expect(availability.baseUom).toBe('KG');
    expect(prisma.inventory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ warehouse_id: 2n, sku_id: 3n }),
      }),
    );
  });
  it('distinguishes a required delivery date from genuinely zero eligible stock', async () => {
    const { service } = setup();
    expect(
      await service.availability({ ...query, deliveryDate: undefined }),
    ).toMatchObject({ availableBase: null, deliveryDateRequired: true });
    expect(await service.availability(query)).toMatchObject({
      availableBase: '0.0000',
      deliveryDateRequired: false,
    });
  });
  it('returns exact large balances and refuses another warehouse scope', async () => {
    const { prisma, core, service } = setup();
    prisma.inventory.findMany.mockResolvedValue([row(1, '9007199254740.1234')]);
    expect((await service.availability(query)).availableBase).toBe(
      '9007199254740.1234',
    );
    jest.spyOn(core, 'scope').mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(service.availability(query)).rejects.toThrow(
      ForbiddenException,
    );
  });
  it('validates query identifiers/dates and preserves zero shelf-life; requires read permissions', async () => {
    const pipe = new NumericBoundaryValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const result = (await pipe.transform(
      { ...query, minimumShelfLifeDays: '0' },
      { type: 'query', metatype: OutboundAvailabilityDto },
    )) as OutboundAvailabilityDto;
    expect(result.minimumShelfLifeDays).toBe(0);
    for (const patch of [
      { skuId: '0' },
      { warehouseId: '-1' },
      { minimumShelfLifeDays: '366' },
      { deliveryDate: 'invalid' },
    ]) {
      await expect(
        pipe.transform(
          { ...query, ...patch },
          { type: 'query', metatype: OutboundAvailabilityDto },
        ),
      ).rejects.toThrow(BadRequestException);
    }
    expect(
      Reflect.getMetadata(
        PERMISSION_KEY,
        OutboundController.prototype.availability,
      ),
    ).toEqual([
      PERMISSION.OUTBOUND.READ,
      PERMISSION.INVENTORY.READ,
      PERMISSION.SKU.READ,
    ]);
  });
});
