import { ForbiddenException } from '@nestjs/common';
import { PERMISSION } from '../constant/permission.constant';
import { PERMISSION_KEY, ROLES_KEY } from '../decorators/permission.decorator';
import { ProtectGuard } from './protect.guard';

describe('ProtectGuard warehouse authorization', () => {
  const parent = Object.getPrototypeOf(ProtectGuard.prototype);
  let passportSpy: jest.SpyInstance;
  let prisma: any;
  let reflector: any;
  let guard: ProtectGuard;

  const assignment = (role: string, warehouseId: bigint | null) => ({
    role: { code: role, role_permissions: [] },
    warehouse_id: warehouseId,
  });
  const context = (request: any) =>
    ({
      getHandler: () => function handler() {},
      getClass: () => class Controller {},
      switchToHttp: () => ({ getRequest: () => request }),
    }) as any;

  beforeEach(() => {
    passportSpy = jest.spyOn(parent, 'canActivate').mockResolvedValue(true);
    prisma = {
      inventory: { findUnique: jest.fn() },
      locations: { findUnique: jest.fn() },
      inventory_reservations: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
    };
    reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
      get: jest.fn((key) => (key === ROLES_KEY ? ['WH_MANAGER'] : undefined)),
    };
    guard = new ProtectGuard(reflector, prisma);
  });
  afterEach(() => passportSpy.mockRestore());

  it('uses a header-only warehouse filter with an Express 5 query getter', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.INBOUND.CREATE : undefined,
    );
    const request = {
      originalUrl: '/api/inbound/receipts',
      method: 'GET',
      headers: { 'x-warehouse-id': '2' },
      body: {},
      params: {},
      get query() {
        return {};
      },
      user: {
        user_roles: [
          {
            warehouse_id: 2n,
            role: {
              code: 'RECEIVER',
              role_permissions: [
                { permission: { code: PERMISSION.INBOUND.CREATE } },
              ],
            },
          },
        ],
      },
    };
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect((request.query as any).warehouseId).toBe('2');
    expect((request as any).authorizedWarehouseScope).toEqual({
      kind: 'selected',
      warehouseId: 2n,
    });
  });

  it.each(['invalid', '0', '-1', '1,2'])(
    'rejects an invalid warehouse header %s',
    async (header) => {
      const request = {
        originalUrl: '/api/inventory',
        method: 'GET',
        headers: { 'x-warehouse-id': header },
        body: {},
        query: {},
        params: {},
        user: { user_roles: [assignment('WH_MANAGER', null)] },
      };
      await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    },
  );

  it.each([
    '/api/inbound/receipts/confirm',
    '/api/transfer/request',
    '/api/transfer/confirm',
  ])(
    'rejects header/body conflicts before authorizing %s',
    async (pathname) => {
      reflector.get.mockImplementation((key) =>
        key === PERMISSION_KEY ? PERMISSION.INBOUND.RECEIVE : undefined,
      );
      const request = {
        originalUrl: pathname,
        method: 'POST',
        headers: { 'x-warehouse-id': '1' },
        body: { warehouseId: 2 },
        query: {},
        params: {},
        user: { user_roles: [] },
      };
      await expect(guard.canActivate(context(request))).rejects.toThrow(
        'Conflicting warehouse context',
      );
    },
  );

  it('does not allow a warehouse header to grant unassigned warehouse access', async () => {
    const request = {
      originalUrl: '/api/inventory',
      method: 'GET',
      headers: { 'x-warehouse-id': '2' },
      body: {},
      query: {},
      params: {},
      user: { user_roles: [assignment('WH_MANAGER', 1n)] },
    };
    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects allocation in another warehouse', async () => {
    const request = {
      originalUrl: '/api/inventory/outbound/allocate',
      method: 'POST',
      body: { warehouseId: 2 },
      query: {},
      params: {},
      user: { user_roles: [assignment('WH_MANAGER', 1n)] },
    };
    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('does not let a global viewer expand a scoped manager assignment', async () => {
    prisma.inventory_reservations.findMany.mockResolvedValue([
      { inventory: { warehouse_id: 2n } },
    ]);
    const request = {
      originalUrl: '/api/inventory/outbound/SO-1/reservations',
      method: 'GET',
      body: {},
      query: {},
      params: { referenceId: 'SO-1' },
      user: {
        user_roles: [assignment('VIEWER', null), assignment('WH_MANAGER', 1n)],
      },
    };
    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('accepts a manager assigned to the requested warehouse', async () => {
    const request = {
      originalUrl: '/api/inventory/outbound/allocate',
      method: 'POST',
      body: { warehouseId: 1 },
      query: {},
      params: {},
      user: { user_roles: [assignment('WH_MANAGER', 1n)] },
    };
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect((request as any).authorizedWarehouseScope).toEqual({
      kind: 'selected',
      warehouseId: 1n,
    });
  });

  it('rejects conflicting warehouse filters even if the user has both assignments', async () => {
    const request = {
      originalUrl: '/api/inventory',
      method: 'GET',
      body: { warehouseId: 1 },
      query: { warehouseId: 2 },
      params: {},
      user: {
        user_roles: [
          assignment('WH_MANAGER', 1n),
          assignment('WH_MANAGER', 2n),
        ],
      },
    };
    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects a location filter pointing to another warehouse', async () => {
    prisma.locations.findUnique.mockResolvedValue({ warehouse_id: 2n });
    const request = {
      originalUrl: '/api/inventory?warehouseId=1&locationId=20',
      method: 'GET',
      body: {},
      query: { warehouseId: 1, locationId: 20 },
      params: {},
      user: { user_roles: [assignment('WH_MANAGER', 1n)] },
    };
    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('requires the permission on the same warehouse assignment as the role', async () => {
    reflector.get.mockImplementation((key) =>
      key === ROLES_KEY
        ? ['WH_MANAGER']
        : key === PERMISSION_KEY
          ? PERMISSION.OUTBOUND.ALLOCATE
          : undefined,
    );
    const request = {
      originalUrl: '/api/inventory/outbound/allocate',
      method: 'POST',
      body: { warehouseId: 2 },
      query: {},
      params: {},
      user: {
        user_roles: [
          {
            ...assignment('WH_MANAGER', 2n),
            role: { code: 'WH_MANAGER', role_permissions: [] },
          },
          {
            ...assignment('VIEWER', null),
            role: {
              code: 'VIEWER',
              role_permissions: [
                { permission: { code: PERMISSION.OUTBOUND.ALLOCATE } },
              ],
            },
          },
        ],
      },
    };
    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows a custom role only when its permission covers the requested warehouse', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.INVENTORY.READ : undefined,
    );
    const request = {
      originalUrl: '/api/inventory?warehouseId=1',
      method: 'GET',
      body: {},
      query: { warehouseId: 1 },
      params: {},
      user: {
        user_roles: [
          {
            warehouse_id: 1n,
            role: {
              code: 'CUSTOM',
              role_permissions: [
                { permission: { code: PERMISSION.INVENTORY.READ } },
              ],
            },
          },
        ],
      },
    };
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
  });

  it('allows an authenticated account without a role to read its own profile', async () => {
    reflector.get.mockReturnValue(undefined);
    const request = {
      originalUrl: '/api/auth/me',
      method: 'GET',
      body: {},
      query: {},
      params: {},
      user: { user_roles: [] },
    };
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
  });

  it('requires a global administrator for role management endpoints', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.USER.READ : undefined,
    );
    const request = {
      originalUrl: '/api/roles',
      method: 'GET',
      body: {},
      query: {},
      params: {},
      user: {
        user_roles: [
          {
            warehouse_id: null,
            role: {
              code: 'CUSTOM_ADMIN',
              role_permissions: [
                { permission: { code: PERMISSION.USER.READ } },
              ],
            },
          },
        ],
      },
    };

    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('requires both role creation and update permissions to create a role', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY
        ? [PERMISSION.USER.CREATE, PERMISSION.USER.UPDATE]
        : undefined,
    );
    const request = {
      originalUrl: '/api/roles',
      method: 'POST',
      body: {},
      query: {},
      params: {},
      user: {
        user_roles: [
          {
            warehouse_id: null,
            role: {
              code: 'ADMIN',
              role_permissions: [
                { permission: { code: PERMISSION.USER.CREATE } },
              ],
            },
          },
        ],
      },
    };

    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const authorizedRequest = {
      ...request,
      user: {
        user_roles: [
          {
            warehouse_id: null,
            role: {
              code: 'ADMIN',
              role_permissions: [
                { permission: { code: PERMISSION.USER.CREATE } },
                { permission: { code: PERMISSION.USER.UPDATE } },
              ],
            },
          },
        ],
      },
    };
    await expect(guard.canActivate(context(authorizedRequest))).resolves.toBe(
      true,
    );
  });
  it.each(['allocations', 'picks'])(
    'denies a nested %s inventory from another warehouse',
    async (field) => {
      reflector.get.mockImplementation((key) =>
        key === PERMISSION_KEY ? PERMISSION.OUTBOUND.RESERVE : undefined,
      );
      prisma.inventory.findMany = jest
        .fn()
        .mockResolvedValue([{ id: 10n, warehouse_id: 2n }]);
      const request = {
        originalUrl: '/api/outbound/reserve',
        method: 'POST',
        headers: { 'x-warehouse-id': '1' },
        query: {},
        params: {},
        body: { warehouseId: 1, [field]: [{ inventoryId: 10, quantity: 1 }] },
        user: {
          user_roles: [
            {
              warehouse_id: 1n,
              role: {
                code: 'OPERATOR',
                role_permissions: [
                  { permission: { code: PERMISSION.OUTBOUND.RESERVE } },
                ],
              },
            },
          ],
        },
      };
      await expect(guard.canActivate(context(request))).rejects.toThrow(
        ForbiddenException,
      );
    },
  );

  it('allows Admin with INVENTORY.READ to query GET /api/inventory with warehouseId=1 and non-existent locationId=1024', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.INVENTORY.READ : undefined,
    );
    prisma.locations.findUnique.mockResolvedValue(null);
    const request = {
      originalUrl:
        '/api/inventory?warehouseId=1&locationId=1024&skuId=2001&page=1&pageSize=10',
      method: 'GET',
      headers: {},
      query: {
        warehouseId: '1',
        locationId: '1024',
        skuId: '2001',
        page: '1',
        pageSize: '10',
      },
      body: {},
      params: {},
      user: {
        user_roles: [
          {
            warehouse_id: null,
            role: {
              code: 'ADMIN',
              role_permissions: [
                { permission: { code: PERMISSION.INVENTORY.READ } },
              ],
            },
          },
        ],
      },
    };
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect((request as any).authorizedWarehouseScope).toEqual({
      kind: 'selected',
      warehouseId: 1n,
    });
  });

  it('allows warehouse manager of warehouse 1 to query GET /api/inventory with non-existent locationId=1024', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.INVENTORY.READ : undefined,
    );
    prisma.locations.findUnique.mockResolvedValue(null);
    const request = {
      originalUrl:
        '/api/inventory?warehouseId=1&locationId=1024&skuId=2001&page=1&pageSize=10',
      method: 'GET',
      headers: {},
      query: {
        warehouseId: '1',
        locationId: '1024',
        skuId: '2001',
        page: '1',
        pageSize: '10',
      },
      body: {},
      params: {},
      user: {
        user_roles: [
          {
            warehouse_id: 1n,
            role: {
              code: 'WH_MANAGER',
              role_permissions: [
                { permission: { code: PERMISSION.INVENTORY.READ } },
              ],
            },
          },
        ],
      },
    };
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
  });

  it('rejects warehouse manager of warehouse 2 querying warehouse 1 with non-existent locationId=1024', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.INVENTORY.READ : undefined,
    );
    prisma.locations.findUnique.mockResolvedValue(null);
    const request = {
      originalUrl:
        '/api/inventory?warehouseId=1&locationId=1024&skuId=2001&page=1&pageSize=10',
      method: 'GET',
      headers: {},
      query: {
        warehouseId: '1',
        locationId: '1024',
        skuId: '2001',
        page: '1',
        pageSize: '10',
      },
      body: {},
      params: {},
      user: {
        user_roles: [
          {
            warehouse_id: 2n,
            role: {
              code: 'WH_MANAGER',
              role_permissions: [
                { permission: { code: PERMISSION.INVENTORY.READ } },
              ],
            },
          },
        ],
      },
    };
    await expect(guard.canActivate(context(request))).rejects.toThrow(
      'Warehouse access denied',
    );
  });

  it('rejects non-global user querying non-existent locationId without warehouseId with Warehouse filter required', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.INVENTORY.READ : undefined,
    );
    prisma.locations.findUnique.mockResolvedValue(null);
    const request = {
      originalUrl: '/api/inventory?locationId=1024',
      method: 'GET',
      headers: {},
      query: {
        locationId: '1024',
      },
      body: {},
      params: {},
      user: {
        user_roles: [
          {
            warehouse_id: 1n,
            role: {
              code: 'STAFF',
              role_permissions: [
                { permission: { code: PERMISSION.INVENTORY.READ } },
              ],
            },
          },
        ],
      },
    };
    await expect(guard.canActivate(context(request))).rejects.toThrow(
      'Warehouse filter required',
    );
  });
  it('aggregates only warehouses with the requested permission for all-mode lists', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.REPORT.READ : undefined,
    );
    const role = (code: string) => ({
      code: 'WH_MANAGER',
      role_permissions: [{ permission: { code } }],
    });
    const request: any = {
      originalUrl: '/api/reports/inventory-visual',
      method: 'GET',
      headers: {},
      query: {},
      body: {},
      params: {},
      user: {
        user_roles: [
          { warehouse_id: 2n, role: role(PERMISSION.REPORT.READ) },
          { warehouse_id: 7n, role: role(PERMISSION.REPORT.READ) },
          { warehouse_id: 9n, role: role(PERMISSION.SKU.READ) },
        ],
      },
    };
    expect(await guard.canActivate(context(request))).toBe(true);
    expect(request.authorizedWarehouseScope).toEqual({
      kind: 'multiple',
      warehouseIds: [2n, 7n],
    });
  });
  it('aggregates inventory only across assignments carrying inventory read', async () => {
    reflector.get.mockImplementation((key) =>
      key === PERMISSION_KEY ? PERMISSION.INVENTORY.READ : undefined,
    );
    const role = (code) => ({
      code: 'STAFF',
      role_permissions: [{ permission: { code } }],
    });
    const request: any = {
      originalUrl: '/api/inventory/summary',
      method: 'GET',
      headers: {},
      query: {},
      params: {},
      body: {},
      user: {
        user_roles: [
          { warehouse_id: 2n, role: role(PERMISSION.INVENTORY.READ) },
          { warehouse_id: 7n, role: role(PERMISSION.INVENTORY.READ) },
          { warehouse_id: 9n, role: role(PERMISSION.SKU.READ) },
        ],
      },
    };
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(request.authorizedWarehouseScope).toEqual({
      kind: 'multiple',
      warehouseIds: [2n, 7n],
    });
  });
  it.each([
    ['outbound/orders', 'outbound_orders', { warehouse_id: 3n }],
    ['outbound/pick-tasks', 'pick_tasks', { order: { warehouse_id: 3n } }],
    ['outbound/packages', 'outbound_packages', { order: { warehouse_id: 3n } }],
    ['inbound/receipts', 'receipts', { warehouse_id: 3n }],
    ['inbound/putaway/tasks', 'movement_tasks', { warehouse_id: 3n }],
  ])(
    'resolves persisted scope for %s before trusting the client warehouse',
    async (path, model, row) => {
      prisma[model as string] = {
        findUnique: jest.fn().mockResolvedValue(row),
      };
      reflector.get.mockImplementation((key) =>
        key === PERMISSION_KEY ? PERMISSION.OUTBOUND.READ : undefined,
      );
      const request = {
        originalUrl: `/api/${path}/8`,
        method: 'GET',
        headers: { 'x-warehouse-id': '2' },
        query: {},
        params: { id: '8' },
        body: {},
        user: {
          user_roles: [
            {
              warehouse_id: 2n,
              role: {
                code: 'STAFF',
                role_permissions: [
                  { permission: { code: PERMISSION.OUTBOUND.READ } },
                ],
              },
            },
          ],
        },
      };
      await expect(guard.canActivate(context(request))).rejects.toThrow(
        'Warehouse context does not match resource',
      );
    },
  );
});
