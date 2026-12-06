import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { UserService } from './user.service';

const createUser = (overrides: Record<string, unknown> = {}) => ({
  id: 23n,
  username: 'warehouse-staff',
  full_name: 'Warehouse Staff',
  email: 'staff@example.com',
  phone: null,
  gender: null,
  birth_day: null,
  avatar: null,
  status: 'ACTIVE',
  failed_login_count: 2,
  locked_until: null,
  is_deleted: false,
  created_at: new Date('2026-10-01T00:00:00.000Z'),
  updated_at: new Date('2026-10-01T00:00:00.000Z'),
  user_roles: [],
  ...overrides,
});

describe('UserService initial role grants', () => {
  const prisma = {
    users: { findFirst: jest.fn() },
    user_roles: { findMany: jest.fn() },
    roles: { findUnique: jest.fn() },
    warehouses: { findUnique: jest.fn() },
    withActor: jest.fn(),
  };
  const tx = { users: { create: jest.fn() } };
  const dto = {
    name: 'New User',
    email: 'new@example.com',
    password: 'new-user-password',
    role: 'RECEIVER',
    warehouseId: 2,
  };
  let service: UserService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.users.findFirst.mockResolvedValue(null);
    prisma.roles.findUnique.mockImplementation(async ({ where }) => ({
      id: 3n,
      code: where.code,
      is_active: true,
    }));
    prisma.warehouses.findUnique.mockResolvedValue({ id: 2n });
    prisma.withActor.mockImplementation(async (_actorId, operation) =>
      operation(tx),
    );
    tx.users.create.mockResolvedValue(createUser());
    service = new UserService(prisma as unknown as PrismaService);
  });

  it.each([
    ['ADMIN', 2, null],
    ['WH_MANAGER', 2, null],
    ['VIEWER', 3, 2n],
    ['VIEWER', undefined, 2n],
  ] as const)(
    'rejects a new user with a peer/higher or out-of-scope initial role',
    async (role, warehouseId, actorWarehouse) => {
      prisma.user_roles.findMany.mockResolvedValue([
        {
          user_id: 5n,
          role: { code: 'WH_MANAGER' },
          warehouse_id: actorWarehouse,
        },
      ]);
      await expect(
        service.create({ ...dto, role, warehouseId }, 5n),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.withActor).not.toHaveBeenCalled();
      expect(tx.users.create).not.toHaveBeenCalled();
    },
  );

  it('creates an initial lower role in the actor warehouse', async () => {
    prisma.user_roles.findMany.mockResolvedValue([
      { user_id: 5n, role: { code: 'WH_MANAGER' }, warehouse_id: 2n },
    ]);
    await service.create(dto, 5n);
    expect(tx.users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          user_roles: {
            create: expect.objectContaining({ role_id: 3n, warehouse_id: 2n }),
          },
        }),
      }),
    );
  });
});

describe('UserService account lock actions', () => {
  const transaction = { users: { update: jest.fn() } };
  const prisma = {
    users: { findUnique: jest.fn() },
    user_roles: { findMany: jest.fn() },
    withActor: jest.fn(),
  };
  let service: UserService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user_roles.findMany.mockResolvedValue([
      { user_id: 5n, role: { code: 'ADMIN' }, warehouse_id: null },
      { user_id: 23n, role: { code: 'RECEIVER' }, warehouse_id: 2n },
    ]);
    prisma.withActor.mockImplementation(async (_actorId, operation) =>
      operation(transaction),
    );
    service = new UserService(prisma as unknown as PrismaService);
  });

  it('permanently locks an account and invalidates existing tokens', async () => {
    const currentUser = createUser();
    prisma.users.findUnique.mockResolvedValue(currentUser);
    transaction.users.update.mockResolvedValue(
      createUser({ status: 'LOCKED', failed_login_count: 0 }),
    );

    const result = await service.lock(23n, 5n);

    expect(result.status).toBe('LOCKED');
    expect(prisma.withActor).toHaveBeenCalledWith(5n, expect.any(Function));
    expect(transaction.users.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 23n },
        data: expect.objectContaining({
          status: 'LOCKED',
          failed_login_count: 0,
          locked_until: null,
          token_version: { increment: 1 },
          updated_by: 5n,
        }),
      }),
    );
  });

  it('unlocks an account and clears the temporary login lock', async () => {
    prisma.users.findUnique.mockResolvedValue(
      createUser({
        status: 'LOCKED',
        failed_login_count: 0,
        locked_until: new Date('2026-10-01T00:15:00.000Z'),
      }),
    );
    transaction.users.update.mockResolvedValue(
      createUser({ status: 'ACTIVE', failed_login_count: 0 }),
    );

    const result = await service.unlock(23n, 5n);

    expect(result.status).toBe('ACTIVE');
    expect(transaction.users.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 23n },
        data: expect.objectContaining({
          status: 'ACTIVE',
          failed_login_count: 0,
          locked_until: null,
          token_version: { increment: 1 },
          updated_by: 5n,
        }),
      }),
    );
  });

  it('does not write again when an account is already permanently locked', async () => {
    prisma.users.findUnique.mockResolvedValue(
      createUser({
        status: 'LOCKED',
        failed_login_count: 0,
        locked_until: null,
      }),
    );

    const result = await service.lock(23n, 5n);

    expect(result.status).toBe('LOCKED');
    expect(prisma.withActor).not.toHaveBeenCalled();
    expect(transaction.users.update).not.toHaveBeenCalled();
  });

  it('does not change deleted or missing accounts', async () => {
    prisma.users.findUnique.mockResolvedValue(null);

    await expect(service.lock(23n, 5n)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.withActor).not.toHaveBeenCalled();
  });
});

describe('UserService account hierarchy protection', () => {
  const transaction = { users: { update: jest.fn() } };
  const prisma = {
    users: { findUnique: jest.fn() },
    user_roles: { findMany: jest.fn(), findFirst: jest.fn() },
    roles: { findUnique: jest.fn() },
    withActor: jest.fn(),
  };
  let service: UserService;
  const assignments = (
    actorWarehouse: bigint | null,
    targetWarehouse: bigint | null,
    targetRole = 'WH_MANAGER',
    actorRole = 'WH_MANAGER',
  ) => [
    { user_id: 5n, role: { code: actorRole }, warehouse_id: actorWarehouse },
    { user_id: 23n, role: { code: targetRole }, warehouse_id: targetWarehouse },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.users.findUnique.mockResolvedValue(createUser());
    prisma.user_roles.findFirst.mockResolvedValue({ id: 7n, user_id: 23n });
    transaction.users.update.mockResolvedValue(createUser());
    prisma.withActor.mockImplementation(async (_actorId, operation) =>
      operation(transaction),
    );
    service = new UserService(prisma as unknown as PrismaService);
  });

  const actions = [
    ['update', (s: UserService) => s.update(23n, { name: 'Updated' }, 5n)],
    ['delete', (s: UserService) => s.remove(23n, 5n)],
    ['lock', (s: UserService) => s.lock(23n, 5n)],
    ['unlock', (s: UserService) => s.unlock(23n, 5n)],
    [
      'assign role',
      (s: UserService) => s.assignRole(23n, { role: 'RECEIVER' }, 5n),
    ],
    ['revoke role', (s: UserService) => s.revokeRole(23n, 7n, 5n)],
  ] as const;

  describe.each([
    ['same role in the same warehouse', 2n, 2n],
    ['two system-wide admins', null, null],
    ['a global role and the same role in a warehouse', null, 2n],
    ['a warehouse role and the same global role', 2n, null],
  ] as const)('%s', (_name, actorWarehouse, targetWarehouse) => {
    it.each(actions)('rejects %s without writing', async (_action, execute) => {
      prisma.user_roles.findMany.mockResolvedValue(
        assignments(actorWarehouse, targetWarehouse),
      );
      await expect(execute(service)).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.withActor).not.toHaveBeenCalled();
      expect(transaction.users.update).not.toHaveBeenCalled();
      expect(prisma.roles.findUnique).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['lower role in the same warehouse', 2n, 2n, 'RECEIVER'],
    ['global manager managing a lower role', null, 2n, 'RECEIVER'],
  ] as const)(
    'allows update and delete for %s',
    async (_name, actorWarehouse, targetWarehouse, targetRole) => {
      prisma.user_roles.findMany.mockResolvedValue(
        assignments(actorWarehouse, targetWarehouse, targetRole),
      );
      await service.update(23n, { name: 'Updated' }, 5n);
      await service.remove(23n, 5n);
      expect(prisma.withActor).toHaveBeenCalledTimes(2);
      expect(transaction.users.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ full_name: 'Updated' }),
        }),
      );
      expect(transaction.users.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ is_deleted: true }),
        }),
      );
    },
  );

  it('checks all assignments, including a matching secondary role', async () => {
    prisma.user_roles.findMany.mockResolvedValue([
      ...assignments(2n, 2n, 'RECEIVER'),
      { user_id: 23n, role: { code: 'WH_MANAGER' }, warehouse_id: 2n },
    ]);
    await expect(service.remove(23n, 5n)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.withActor).not.toHaveBeenCalled();
  });

  it('loads only active roles and unexpired assignments from the database', async () => {
    prisma.user_roles.findMany.mockResolvedValue(
      assignments(2n, 2n, 'RECEIVER'),
    );
    await service.update(23n, { name: 'Updated' }, 5n);
    expect(prisma.user_roles.findMany).toHaveBeenCalledWith({
      where: {
        user_id: { in: [5n, 23n] },
        is_active: true,
        role: { is_active: true },
        OR: [{ expires_at: null }, { expires_at: { gt: expect.any(Date) } }],
      },
      select: {
        user_id: true,
        role: { select: { code: true } },
        warehouse_id: true,
      },
    });
  });

  it('rejects actors whose assignments have been revoked', async () => {
    prisma.user_roles.findMany.mockResolvedValue([
      { user_id: 23n, role: { code: 'RECEIVER' }, warehouse_id: 2n },
    ]);
    await expect(service.remove(23n, 5n)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.withActor).not.toHaveBeenCalled();
  });

  it('does not allow account administration on the actor account itself', async () => {
    prisma.user_roles.findMany.mockResolvedValue([
      { user_id: 5n, role: { code: 'ADMIN' }, warehouse_id: null },
    ]);
    await expect(service.remove(5n, 5n)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.withActor).not.toHaveBeenCalled();
  });

  it.each(actions)(
    'a higher secondary role permits %s despite a shared old role',
    async (action, execute) => {
      prisma.user_roles.findMany.mockResolvedValue([
        ...assignments(2n, 2n, 'RECEIVER', 'RECEIVER'),
        { user_id: 5n, role: { code: 'ADMIN' }, warehouse_id: null },
      ]);
      prisma.roles.findUnique.mockResolvedValue({
        id: 3n,
        code: 'SUPERVISOR',
        is_active: true,
      });
      if (action === 'assign role')
        prisma.user_roles.findFirst.mockResolvedValue({
          id: 7n,
          user_id: 23n,
          role_id: 3n,
          warehouse_id: null,
          is_active: false,
        });
      const assigned = {
        id: 7n,
        user_id: 23n,
        role_id: 3n,
        warehouse_id: null,
        is_active: true,
        expires_at: null,
        role: { code: 'SUPERVISOR', name: 'Supervisor' },
        warehouse: null,
      };
      const tx = {
        ...transaction,
        user_roles: { update: jest.fn().mockResolvedValue(assigned) },
      };
      prisma.withActor.mockImplementation(async (_actorId, operation) =>
        operation(tx),
      );
      await execute(service);
      expect(prisma.withActor).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ['higher target role', assignments(2n, 2n, 'ADMIN')],
    ['peer employee roles', assignments(2n, 2n, 'PICKER', 'RECEIVER')],
    ['foreign warehouse', assignments(2n, 3n, 'RECEIVER')],
    ['global target', assignments(2n, null, 'RECEIVER')],
    ['unassigned target without global authority', [assignments(2n, 2n)[0]]],
    [
      'higher role is in another warehouse',
      [
        ...assignments(2n, 2n),
        { user_id: 5n, role: { code: 'ADMIN' }, warehouse_id: 3n },
      ],
    ],
    [
      'target also has an uncovered warehouse',
      [
        ...assignments(2n, 2n, 'RECEIVER'),
        { user_id: 23n, role: { code: 'VIEWER' }, warehouse_id: 3n },
      ],
    ],
  ])('rejects account changes for %s', async (_name, roles) => {
    prisma.user_roles.findMany.mockResolvedValue(roles);
    for (const [, execute] of actions)
      await expect(execute(service)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.withActor).not.toHaveBeenCalled();
  });

  it.each([
    ['ADMIN', 2, null],
    ['WH_MANAGER', 2, null],
    ['VIEWER', 3, 2n],
    ['VIEWER', undefined, 2n],
  ] as const)(
    'rejects assigning %s outside hierarchy or scope',
    async (code, warehouseId, actorWarehouse) => {
      prisma.user_roles.findMany.mockResolvedValue(
        assignments(actorWarehouse, 2n, 'RECEIVER'),
      );
      prisma.roles.findUnique.mockResolvedValue({
        id: 3n,
        code,
        is_active: true,
      });
      await expect(
        service.assignRole(23n, { role: code, warehouseId }, 5n),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.withActor).not.toHaveBeenCalled();
    },
  );
});
