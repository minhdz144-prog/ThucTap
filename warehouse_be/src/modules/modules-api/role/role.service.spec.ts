import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { RoleService } from './role.service';

describe('RoleService', () => {
  const date = new Date('2026-10-02T00:00:00.000Z');
  const roleRecord = (permissions: Array<{ id: bigint; code: string }> = []) =>
    ({
      id: 5n,
      code: 'AUDITOR',
      name: 'Auditor',
      description: null,
      is_active: true,
      created_at: date,
      updated_at: date,
      role_permissions: permissions.map((permission) => ({
        permission: {
          ...permission,
          module: permission.code.split('.')[0],
          action: permission.code.split('.')[1],
          description: null,
        },
      })),
    }) as any;

  let prisma: any;
  let tx: any;
  let service: RoleService;

  beforeEach(() => {
    tx = {
      permissions: { findMany: jest.fn() },
      role_permissions: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user_roles: { findFirst: jest.fn().mockResolvedValue(null) },
      roles: {
        create: jest.fn().mockResolvedValue({ id: 5n }),
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue(roleRecord([{ id: 10n, code: 'INVENTORY.READ' }])),
        update: jest.fn().mockResolvedValue(
          roleRecord([
            { id: 10n, code: 'INVENTORY.READ' },
            { id: 11n, code: 'OUTBOUND.READ' },
          ]),
        ),
      },
    };
    prisma = {
      roles: {
        findUnique: jest.fn().mockResolvedValue({ id: 5n }),
      },
      permissions: {
        findMany: jest.fn(),
      },
      withActor: jest.fn((_actorId, operation) => operation(tx)),
    };
    service = new RoleService(prisma);
  });

  it('creates a role with its permissions in one transaction', async () => {
    tx.permissions.findMany.mockResolvedValue([
      { id: 10n, code: 'INVENTORY.READ' },
    ]);

    const result = await service.create(
      {
        code: 'AUDITOR',
        name: 'Auditor',
        permissionCodes: ['INVENTORY.READ'],
      },
      1n,
    );

    expect(tx.roles.create).toHaveBeenCalledWith({
      data: {
        code: 'AUDITOR',
        name: 'Auditor',
        description: undefined,
        created_by: 1n,
        updated_by: 1n,
      },
      select: { id: true },
    });
    expect(tx.role_permissions.createMany).toHaveBeenCalledWith({
      data: [
        {
          role_id: 5n,
          permission_id: 10n,
          created_by: 1n,
          updated_by: 1n,
        },
      ],
      skipDuplicates: true,
    });
    expect(result.permissions.map(({ code }) => code)).toEqual([
      'INVENTORY.READ',
    ]);
  });

  it('rejects an invalid permission without creating the role', async () => {
    tx.permissions.findMany.mockResolvedValue([]);

    await expect(
      service.create(
        {
          code: 'AUDITOR',
          name: 'Auditor',
          permissionCodes: ['INVENTORY.READ'],
        },
        1n,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.roles.create).not.toHaveBeenCalled();
  });

  it('still creates a role when no permission list is provided', async () => {
    tx.roles.findUniqueOrThrow.mockResolvedValue(roleRecord());

    const result = await service.create(
      { code: 'AUDITOR', name: 'Auditor' },
      1n,
    );

    expect(tx.permissions.findMany).not.toHaveBeenCalled();
    expect(tx.role_permissions.createMany).not.toHaveBeenCalled();
    expect(result.permissions).toEqual([]);
  });

  it('replaces the permission set atomically and returns the updated role', async () => {
    prisma.permissions.findMany.mockResolvedValue([
      { id: 10n, code: 'INVENTORY.READ' },
      { id: 11n, code: 'OUTBOUND.READ' },
    ]);

    const result = await service.assignPermissions(
      5n,
      { permissionCodes: ['INVENTORY.READ', 'OUTBOUND.READ'] },
      1n,
    );

    expect(prisma.withActor).toHaveBeenCalledWith(1n, expect.any(Function));
    expect(tx.role_permissions.deleteMany).toHaveBeenCalledWith({
      where: {
        role_id: 5n,
        permission_id: { notIn: [10n, 11n] },
      },
    });
    expect(tx.role_permissions.createMany).toHaveBeenCalledWith({
      data: [
        {
          role_id: 5n,
          permission_id: 10n,
          created_by: 1n,
          updated_by: 1n,
        },
        {
          role_id: 5n,
          permission_id: 11n,
          created_by: 1n,
          updated_by: 1n,
        },
      ],
      skipDuplicates: true,
    });
    expect(result.permissions.map(({ code }) => code)).toEqual([
      'INVENTORY.READ',
      'OUTBOUND.READ',
    ]);
  });

  it('supports clearing every permission from a role', async () => {
    prisma.permissions.findMany.mockResolvedValue([]);
    tx.roles.update.mockResolvedValue(roleRecord());

    await service.assignPermissions(5n, { permissionCodes: [] }, 1n);

    expect(tx.role_permissions.deleteMany).toHaveBeenCalledWith({
      where: { role_id: 5n },
    });
    expect(tx.role_permissions.createMany).not.toHaveBeenCalled();
  });

  it('rejects unknown or inactive permission codes before writing', async () => {
    prisma.permissions.findMany.mockResolvedValue([
      { id: 10n, code: 'INVENTORY.READ' },
    ]);

    await expect(
      service.assignPermissions(
        5n,
        { permissionCodes: ['INVENTORY.READ', 'OUTBOUND.READ'] },
        1n,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.withActor).not.toHaveBeenCalled();
  });

  it('rejects updates for a role that does not exist', async () => {
    prisma.roles.findUnique.mockResolvedValue(null);

    await expect(
      service.update(99n, { name: 'Updated role' }, 1n),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects an empty role update', async () => {
    await expect(service.update(5n, {}, 1n)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.roles.findUnique).not.toHaveBeenCalled();
  });

  it('rejects deleting a role still assigned to an active user', async () => {
    prisma.roles.findUnique.mockResolvedValue({ id: 5n, is_active: true });
    tx.user_roles.findFirst.mockResolvedValue({ id: 10n });

    await expect(service.remove(5n, 1n)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.user_roles.findFirst).toHaveBeenCalledWith({
      where: { role_id: 5n, is_active: true, user: { is_deleted: false } },
      select: { id: true },
    });
    expect(tx.roles.update).not.toHaveBeenCalled();
  });

  it('keeps role history when deleting an unassigned role', async () => {
    prisma.roles.findUnique.mockResolvedValue({ id: 5n, is_active: true });
    tx.roles.update.mockResolvedValue({ ...roleRecord(), is_active: false });

    const result = await service.remove(5n, 1n);

    expect(tx.roles.update).toHaveBeenCalledWith({
      where: { id: 5n },
      data: { is_active: false, updated_by: 1n },
      select: expect.any(Object),
    });
    expect(result.isActive).toBe(false);
  });

  it('also blocks deactivation through role updates while assigned', async () => {
    tx.user_roles.findFirst.mockResolvedValue({ id: 10n });

    await expect(
      service.update(5n, { isActive: false }, 1n),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.roles.update).not.toHaveBeenCalled();
  });
});
