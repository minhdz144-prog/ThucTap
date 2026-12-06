import { ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { WarehouseScope } from '../../modules-system/request-context/request-context.types';
import { OperationsCoreService } from '../operations/operations-core.service';
import { WarehouseQueryDto } from '../operations/dto/operation-query.dto';
import { OutboundListQueryDto } from './dto/outbound-list-query.dto';
import { OutboundService } from './outbound.service';

describe('Outbound aggregate warehouse scope', () => {
  const query = (values: Partial<OutboundListQueryDto> = {}) =>
    Object.assign(new OutboundListQueryDto(), values);
  let scope: WarehouseScope | undefined;
  const order = {
    id: 7n,
    order_no: 'SO-7',
    warehouse_id: 2n,
    status: 'DRAFT',
    items: [],
    warehouse: { id: 2n, name: 'Kho A' },
  };
  const prisma = {
    currentWarehouseScope: () => scope,
    outbound_orders: {
      findMany: jest.fn().mockResolvedValue([order]),
      count: jest.fn().mockResolvedValue(5),
      groupBy: jest.fn().mockResolvedValue([{ status: 'DRAFT', _count: 5 }]),
    },
    pick_tasks: {
      findMany: jest.fn().mockResolvedValue([{ id: 8n, order }]),
      count: jest.fn().mockResolvedValue(1),
      groupBy: jest
        .fn()
        .mockResolvedValue([{ status: 'REQUESTED', _count: 1 }]),
    },
  };
  let service: OutboundService;
  beforeEach(() => {
    jest.clearAllMocks();
    scope = { kind: 'global', warehouseIds: [] };
    const core = new OperationsCoreService(
      prisma as unknown as PrismaService,
      undefined!,
      undefined!,
    );
    service = new OutboundService(core);
  });

  it('allows omitted warehouse only for list validation and rejects invalid IDs', async () => {
    expect(await validate(plainToInstance(OutboundListQueryDto, {}))).toEqual(
      [],
    );
    expect(await validate(plainToInstance(WarehouseQueryDto, {}))).not.toEqual(
      [],
    );
    for (const warehouseId of ['0', '-1', 'abc', '1.5']) {
      expect(
        await validate(plainToInstance(OutboundListQueryDto, { warehouseId })),
      ).not.toEqual([]);
    }
    expect(
      await validate(
        plainToInstance(OutboundListQueryDto, { warehouseId: '2' }),
      ),
    ).toEqual([]);
  });

  it('lists all authorized warehouses with names, pagination and scope-wide stats', async () => {
    const result = await service.listOrders(
      query({ page: 2, pageSize: 2, search: 'SO', status: 'DRAFT' }),
    );
    expect(prisma.outbound_orders.findMany.mock.calls[0][0]).toMatchObject({
      skip: 2,
      take: 2,
      where: { status: 'DRAFT' },
      include: { warehouse: { select: { id: true, name: true } } },
    });
    expect(
      prisma.outbound_orders.findMany.mock.calls[0][0].where.warehouse_id,
    ).toBeUndefined();
    expect(prisma.outbound_orders.groupBy.mock.calls[0][0].where).toEqual({});
    expect(result.stats).toEqual({ DRAFT: 5 });
    expect(result.pagination).toEqual({
      page: 2,
      pageSize: 2,
      total: 5,
      totalPages: 3,
    });
    expect(result.items[0].warehouse).toEqual(order.warehouse);
    expect(result.items[0].warehouseId).toBe(2n);
  });

  it.each([
    [{ kind: 'selected', warehouseId: 2n }, { warehouse_id: 2n }],
    [
      { kind: 'multiple', warehouseIds: [2n, 3n] },
      { warehouse_id: { in: [2n, 3n] } },
    ],
    [{ kind: 'multiple', warehouseIds: [] }, { warehouse_id: { in: [] } }],
  ] as const)(
    'applies the authorized scope to rows, counts, statistics and picking (%#)',
    async (authorized, filter) => {
      scope = authorized;
      await service.listOrders(query());
      expect(
        prisma.outbound_orders.findMany.mock.calls[0][0].where,
      ).toMatchObject(filter);
      expect(prisma.outbound_orders.count.mock.calls[0][0].where).toMatchObject(
        filter,
      );
      expect(prisma.outbound_orders.groupBy.mock.calls[0][0].where).toEqual(
        filter,
      );
      const result = await service.listPickTasks(query());
      for (const fn of [
        prisma.pick_tasks.findMany,
        prisma.pick_tasks.count,
        prisma.pick_tasks.groupBy,
      ])
        expect(fn.mock.calls[0][0].where.order).toEqual(filter);
      expect(result.items[0].order.warehouse).toEqual(order.warehouse);
    },
  );

  it('rejects unauthorized explicit warehouses before querying either list', async () => {
    scope = { kind: 'selected', warehouseId: 2n };
    await expect(service.listOrders(query({ warehouseId: 3 }))).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.listPickTasks(query({ warehouseId: 3 })),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.outbound_orders.findMany).not.toHaveBeenCalled();
    expect(prisma.pick_tasks.findMany).not.toHaveBeenCalled();
  });

  it.each([undefined, { kind: 'public' }] as const)(
    'fails closed without an authorized scope: %j',
    async (authorized) => {
      scope = authorized;
      await expect(service.listOrders(query())).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.listPickTasks(query())).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.outbound_orders.findMany).not.toHaveBeenCalled();
    },
  );

  it('keeps all → A → B → all filters independent for both lists', async () => {
    for (const warehouseId of [undefined, 2, 3, undefined]) {
      await service.listOrders(query({ warehouseId }));
      await service.listPickTasks(query({ warehouseId }));
    }
    expect(
      prisma.outbound_orders.groupBy.mock.calls.map(([args]) => args.where),
    ).toEqual([{}, { warehouse_id: 2n }, { warehouse_id: 3n }, {}]);
    expect(
      prisma.pick_tasks.findMany.mock.calls.map(([args]) => args.where.order),
    ).toEqual([{}, { warehouse_id: 2n }, { warehouse_id: 3n }, {}]);
  });
  it('rejects invalid or past planned delivery dates before writing', async () => {
    const dto: any = { warehouseId: 2, deliveryDate: '2000-01-01T00:00:00Z' };
    await expect(service.createOutboundOrder(dto)).rejects.toThrow('Ngày giao');
    await expect(service.editOrder(7, dto)).rejects.toThrow('Ngày giao');
    await expect(
      service.createOutboundOrder({ ...dto, deliveryDate: 'invalid' }),
    ).rejects.toThrow('Ngày giao');
  });
});
