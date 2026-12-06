import {
  ROLE_CODE,
  STATUS,
  SYSTEM_ACTOR_USERNAME,
} from '../src/common/constant';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  inspectPermissionSeed,
  seedPermissionCatalog,
} from '../src/common/database/permission-seed';

const prisma = new PrismaClient();

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--check')) {
    throw new Error('Usage: seed-permissions.ts [--check]');
  }
  if (!args.includes('--check')) {
    const result = await prisma.$transaction(
      async (tx) => {
        const actor = await tx.users.findFirst({
          where: {
            username: { equals: SYSTEM_ACTOR_USERNAME, mode: 'insensitive' },
            status: STATUS.INACTIVE,
            password_hash: null,
            is_deleted: false,
          },
          select: { id: true },
        });
        if (!actor)
          throw new Error('SYSTEM audit actor is required before seeding');
        const admin = await tx.roles.findUnique({
          where: { code: ROLE_CODE.ADMIN },
        });
        if (!admin)
          throw new Error('Initialize the ADMIN role with the full seed first');
        await tx.$queryRaw`SELECT set_config('app.actor_user_id', ${actor.id.toString()}, true)`;
        return seedPermissionCatalog(tx, actor.id, admin.id);
      },
      { timeout: 30000 },
    );
    console.log('Permission seed:', JSON.stringify(result));
  }
  const report = await prisma.$transaction(inspectPermissionSeed, {
    isolationLevel: 'RepeatableRead',
  });
  console.log(JSON.stringify(report, null, 2));
  if (!report.complete) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : 'Permission seed failed',
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
