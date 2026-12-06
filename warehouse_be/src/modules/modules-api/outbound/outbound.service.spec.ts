import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { OutboundService } from './outbound.service';
import {
  OperationsCoreService,
  decimal,
  positive,
  assertState,
} from '../operations/operations-core.service';
import { ReceiveReturnDto } from './dto/receive-return.dto';

describe('Outbound persisted operations', () => {
  const inventory = (
    id: number,
    quantity: number,
    expiry: string | null,
    status = 'ACTIVE',
  ) => ({
    id: BigInt(id),
    warehouse_id: 1n,
    sku_id: 1n,
    location_id: BigInt(id),
    lot_id: expiry ? BigInt(id) : null,
    qty_on_hand: decimal(quantity),
    qty_reserved: decimal(0),
    created_at: new Date('2020-01-01'),
    location: {
      is_active: true,
      is_pickable: true,
      purpose: 'STORAGE',
      code: `BIN-${id}`,
    },
    sku: { status: 'ACTIVE', is_expiry_tracked: true },
    lot: expiry
      ? {
          expiry_date: new Date(expiry),
          first_received_at: null,
          status,
          lot_no: `LOT-${id}`,
        }
      : null,
  });
  let service: OutboundService;
  let prisma: any;
  let core: OperationsCoreService;
  beforeEach(() => {
    prisma = {
      skus: {
        findUnique: jest.fn().mockResolvedValue({ id: 1n, status: 'ACTIVE' }),
      },
      warehouses: {
        findUnique: jest.fn().mockResolvedValue({ id: 1n, status: 'ACTIVE' }),
      },
      inventory: { findMany: jest.fn() },
      currentWarehouseScope: () => ({ kind: 'global' }),
    };
    core = new OperationsCoreService(prisma, {} as any, {} as any);
    service = new OutboundService(core);
  });
  it('excludes expired/inactive lots and missing expiry for expiry-tracked SKUs', async () => {
    prisma.inventory.findMany.mockResolvedValue([
      inventory(1, 99, '2000-01-01'),
      inventory(2, 99, '2099-01-01', 'INACTIVE'),
      inventory(3, 99, null),
      inventory(4, 7, '2099-01-01'),
    ]);
    const result = await service.plan(
      prisma,
      1n,
      [{ id: 11n, sku_id: 1n, target_quantity: decimal(10) }],
      new Date('2098-12-30'),
    );
    expect(result.hasShortage).toBe(true);
    expect(result.items[0].shortageQty).toBe(3);
    expect(result.items[0].allocations.map((a) => a.inventoryId)).toEqual([4]);
  });
  it('shares remaining stock across repeated SKU lines', async () => {
    prisma.inventory.findMany.mockResolvedValue([
      inventory(1, 25, '2099-01-01'),
    ]);
    const result = await service.plan(
      prisma,
      1n,
      [
        { id: 11n, sku_id: 1n, target_quantity: decimal(20) },
        { id: 12n, sku_id: 1n, target_quantity: decimal(20) },
      ],
      new Date('2098-12-30'),
    );
    expect(result.items.map((line) => line.allocatedTotal)).toEqual([20, 5]);
    expect(result.items[1].shortageQty).toBe(15);
    expect(result.hasShortage).toBe(true);
  });
  it('uses FEFO then first received date for ties', async () => {
    const late = inventory(1, 10, '2099-12-01');
    const early = inventory(2, 10, '2099-01-01');
    const earlierReceived = inventory(3, 10, '2099-01-01');
    earlierReceived.created_at = new Date('2019-01-01');
    prisma.inventory.findMany.mockResolvedValue([late, early, earlierReceived]);
    const result = await service.plan(
      prisma,
      1n,
      [{ sku_id: 1n, target_quantity: decimal(15) }],
      new Date('2098-12-30'),
    );
    expect(
      result.items[0].allocations.map((a) => [
        a.inventoryId,
        a.allocatedQuantity,
      ]),
    ).toEqual([
      [3, 10],
      [2, 5],
    ]);
  });
  it('requires lineId when a SKU occurs on multiple order lines', () => {
    const order = {
      items: [
        { id: 1n, sku_id: 1n },
        { id: 2n, sku_id: 1n },
      ],
    } as any;
    expect(() => service.selectLine(order, 1)).toThrow(BadRequestException);
    expect(service.selectLine(order, 1, 2).id).toBe(2n);
  });
  it.each([0, -1, 0.00001, Infinity, NaN])(
    'rejects invalid physical quantity %s',
    (value) => expect(() => positive(value)).toThrow(BadRequestException),
  );
  it('keeps decimal arithmetic precise', () =>
    expect(decimal('0.1').plus('0.2').toString()).toBe('0.3'));
  it('rejects actions after shipping', () =>
    expect(() => assertState('SHIPPED', ['PACKED'])).toThrow(
      ConflictException,
    ));
  it('requires a persisted order to exist in the selected warehouse', async () => {
    prisma.outbound_orders = { findFirst: jest.fn().mockResolvedValue(null) };
    await expect(service.getOrder(1, 1)).rejects.toThrow(NotFoundException);
  });
  it('requires a stable key for partial picking retries', async () => {
    await expect(
      service.confirmPick({
        warehouseId: 1,
        orderNo: 'SO',
        stagingLocationId: 1,
        picks: [{ inventoryId: 1, pickedQuantity: 1 }],
      } as any),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('Outbound returns delegation', () => {
  it('requires a stable return number before opening a stock transaction', async () => {
    const write = jest.fn();
    const service = new OutboundService({
      prisma: {},
      write,
    } as unknown as OperationsCoreService);
    await expect(
      service.receiveReturn({ returnNo: '', items: [] } as ReceiveReturnDto),
    ).rejects.toThrow(BadRequestException);
    expect(write).not.toHaveBeenCalled();
  });
});
