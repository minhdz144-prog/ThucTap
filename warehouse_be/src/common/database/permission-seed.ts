import { PERMISSION_DEFINITIONS, ROLE_CODE } from '../constant';
import { Prisma } from '@prisma/client';

type PermissionDatabase = Pick<
  Prisma.TransactionClient,
  'permissions' | 'roles' | 'role_permissions'
>;

/** The ADMIN seed policy grants the catalog; operational roles remain managed manually. */
export async function seedPermissionCatalog(
  tx: PermissionDatabase,
  actorId: bigint,
  adminRoleId: bigint,
) {
  const existing = await tx.permissions.findMany();
  const byCode = new Map(
    existing.map((permission) => [permission.code, permission]),
  );
  const result = { created: 0, updated: 0, adminGrantsAdded: 0 };
  const permissionIds: bigint[] = [];

  for (const definition of PERMISSION_DEFINITIONS) {
    let permission = byCode.get(definition.code);
    if (!permission) {
      permission = await tx.permissions.upsert({
        where: { code: definition.code },
        update: {},
        create: { ...definition, created_by: actorId, updated_by: actorId },
      });
      result.created++;
    } else if (
      permission.module !== definition.module ||
      permission.action !== definition.action ||
      permission.description !== definition.description
    ) {
      permission = await tx.permissions.update({
        where: { id: permission.id },
        data: {
          module: definition.module,
          action: definition.action,
          description: definition.description,
          updated_by: actorId,
        },
      });
      result.updated++;
    }
    // Preserve deliberately disabled permissions and all existing role assignments.
    permissionIds.push(permission.id);
  }

  const grants = await tx.role_permissions.findMany({
    where: { role_id: adminRoleId },
    select: { permission_id: true },
  });
  const grantedIds = new Set(grants.map((grant) => grant.permission_id));
  for (const permissionId of permissionIds) {
    if (grantedIds.has(permissionId)) continue;
    await tx.role_permissions.upsert({
      where: {
        role_id_permission_id: {
          role_id: adminRoleId,
          permission_id: permissionId,
        },
      },
      update: {},
      create: {
        role_id: adminRoleId,
        permission_id: permissionId,
        created_by: actorId,
        updated_by: actorId,
      },
    });
    result.adminGrantsAdded++;
  }
  return result;
}

export async function inspectPermissionSeed(tx: PermissionDatabase) {
  const permissions = await tx.permissions.findMany();
  const admin = await tx.roles.findUnique({ where: { code: ROLE_CODE.ADMIN } });
  const grants = admin
    ? await tx.role_permissions.findMany({ where: { role_id: admin.id } })
    : [];
  const byCode = new Map(
    permissions.map((permission) => [permission.code, permission]),
  );
  const grantedIds = new Set(grants.map((grant) => grant.permission_id));
  const missing: string[] = [];
  const metadataDifferences: string[] = [];
  const inactive: string[] = [];
  const missingAdminGrants: string[] = [];

  for (const definition of PERMISSION_DEFINITIONS) {
    const permission = byCode.get(definition.code);
    if (!permission) missing.push(definition.code);
    else {
      if (!permission.is_active) inactive.push(definition.code);
      if (
        permission.module !== definition.module ||
        permission.action !== definition.action ||
        permission.description !== definition.description
      )
        metadataDifferences.push(definition.code);
    }
    if (!permission || !grantedIds.has(permission.id)) {
      missingAdminGrants.push(definition.code);
    }
  }
  return {
    expectedCount: PERMISSION_DEFINITIONS.length,
    catalogCount: permissions.length,
    missing,
    metadataDifferences,
    inactive,
    adminActive: admin?.is_active ?? false,
    missingAdminGrants,
    complete:
      !!admin?.is_active &&
      [missing, metadataDifferences, inactive, missingAdminGrants].every(
        (items) => items.length === 0,
      ),
  };
}
