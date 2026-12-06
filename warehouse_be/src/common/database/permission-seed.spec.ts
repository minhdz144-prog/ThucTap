import { PERMISSION_DEFINITIONS } from '../constant/permission.constant';
import {
  inspectPermissionSeed,
  seedPermissionCatalog,
} from './permission-seed';

const actorId = 1n;
const adminRoleId = 10n;
const now = new Date('2026-10-07T00:00:00Z');
const permissions = PERMISSION_DEFINITIONS.map((definition, index) => ({
  ...definition,
  id: BigInt(index + 1),
  is_active: true,
  created_by: actorId,
  updated_by: actorId,
  created_at: now,
  updated_at: now,
}));
const reportPermission = permissions.find((row) => row.code === 'REPORT.READ')!;

function database() {
  const db = {
    permissions: {
      findMany: jest.fn().mockResolvedValue(permissions),
      upsert: jest.fn().mockResolvedValue(reportPermission),
      update: jest.fn().mockResolvedValue(reportPermission),
    },
    roles: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: adminRoleId, is_active: true }),
    },
    role_permissions: {
      findMany: jest.fn().mockResolvedValue(
        permissions.map((row) => ({
          role_id: adminRoleId,
          permission_id: row.id,
        })),
      ),
      upsert: jest.fn().mockResolvedValue({}),
    },
  };
  return {
    db,
    tx: db as unknown as Parameters<typeof seedPermissionCatalog>[0],
  };
}

describe('permission-only seeding', () => {
  it('creates a missing catalog permission and grants it only to ADMIN', async () => {
    const { db, tx } = database();
    db.permissions.findMany.mockResolvedValue(
      permissions.filter((row) => row.code !== 'REPORT.READ'),
    );
    db.role_permissions.findMany.mockResolvedValue(
      permissions
        .filter((row) => row.code !== 'REPORT.READ')
        .map((row) => ({ role_id: adminRoleId, permission_id: row.id })),
    );

    expect(await seedPermissionCatalog(tx, actorId, adminRoleId)).toEqual({
      created: 1,
      updated: 0,
      adminGrantsAdded: 1,
    });
    expect(db.permissions.upsert).toHaveBeenCalledWith({
      where: { code: 'REPORT.READ' },
      update: {},
      create: {
        ...PERMISSION_DEFINITIONS.find((row) => row.code === 'REPORT.READ'),
        created_by: actorId,
        updated_by: actorId,
      },
    });
    expect(db.role_permissions.upsert).toHaveBeenCalledTimes(1);
    expect(db.role_permissions.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: {
          role_id: adminRoleId,
          permission_id: reportPermission.id,
          created_by: actorId,
          updated_by: actorId,
        },
      }),
    );
  });

  it('does not write rows when the catalog and ADMIN grants are already complete', async () => {
    const { db, tx } = database();
    expect(await seedPermissionCatalog(tx, actorId, adminRoleId)).toEqual({
      created: 0,
      updated: 0,
      adminGrantsAdded: 0,
    });
    expect(db.permissions.upsert).not.toHaveBeenCalled();
    expect(db.permissions.update).not.toHaveBeenCalled();
    expect(db.role_permissions.upsert).not.toHaveBeenCalled();
  });

  it('repairs metadata with an audit actor while preserving disabled and custom permissions', async () => {
    const { db, tx } = database();
    db.permissions.findMany.mockResolvedValue([
      ...permissions.filter((row) => row.code !== 'REPORT.READ'),
      { ...reportPermission, is_active: false, description: 'Old description' },
      { ...reportPermission, id: 100n, code: 'CUSTOM.READ' },
    ]);
    expect(await seedPermissionCatalog(tx, actorId, adminRoleId)).toEqual({
      created: 0,
      updated: 1,
      adminGrantsAdded: 0,
    });
    expect(db.permissions.update).toHaveBeenCalledTimes(1);
    expect(db.permissions.update).toHaveBeenCalledWith({
      where: { id: reportPermission.id },
      data: {
        module: reportPermission.module,
        action: reportPermission.action,
        description: reportPermission.description,
        updated_by: actorId,
      },
    });
    expect(db.role_permissions.upsert).not.toHaveBeenCalled();
  });

  it('restores a missing ADMIN grant even if the permission already exists', async () => {
    const { db, tx } = database();
    db.role_permissions.findMany.mockResolvedValue(
      permissions
        .filter((row) => row.code !== 'REPORT.READ')
        .map((row) => ({ role_id: adminRoleId, permission_id: row.id })),
    );
    expect(await seedPermissionCatalog(tx, actorId, adminRoleId)).toEqual({
      created: 0,
      updated: 0,
      adminGrantsAdded: 1,
    });
    expect(db.permissions.upsert).not.toHaveBeenCalled();
  });

  it('reports missing permissions and ADMIN grants without writing anything', async () => {
    const { db, tx } = database();
    db.permissions.findMany.mockResolvedValue(
      permissions.filter((row) => row.code !== 'REPORT.READ'),
    );
    expect(await inspectPermissionSeed(tx)).toEqual({
      expectedCount: permissions.length,
      catalogCount: permissions.length - 1,
      missing: ['REPORT.READ'],
      metadataDifferences: [],
      inactive: [],
      adminActive: true,
      missingAdminGrants: ['REPORT.READ'],
      complete: false,
    });
    expect(db.permissions.upsert).not.toHaveBeenCalled();
    expect(db.permissions.update).not.toHaveBeenCalled();
    expect(db.role_permissions.upsert).not.toHaveBeenCalled();
  });

  it('reports disabled catalog permissions and missing ADMIN instead of enabling them', async () => {
    const { db, tx } = database();
    db.permissions.findMany.mockResolvedValue(
      permissions.map((row) => ({
        ...row,
        is_active: row.code !== 'REPORT.READ',
      })),
    );
    db.roles.findUnique.mockResolvedValue(null);
    const report = await inspectPermissionSeed(tx);
    expect(report.complete).toBe(false);
    expect(report.inactive).toEqual(['REPORT.READ']);
    expect(report.adminActive).toBe(false);
    expect(report.missingAdminGrants).toHaveLength(permissions.length);
    expect(db.role_permissions.findMany).not.toHaveBeenCalled();
  });
});
