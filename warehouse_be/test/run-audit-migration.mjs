import { mkdtemp, cp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import assert from 'node:assert/strict';
const raw = process.env.TEST_DATABASE_URL;
const url = new URL(raw || 'http://invalid');
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw new Error('Dedicated local TEST_DATABASE_URL ending in _test required');
const migration = '20261009000000_api_audit_logs';
const directory = await mkdtemp(join(tmpdir(), 'audit-migration-'));
await mkdir(join(directory, 'migrations'));
await cp('prisma/migrations', join(directory, 'migrations'), { recursive: true, filter: p => !p.includes(migration) });
await writeFile(join(directory, 'schema.prisma'), await readFile('prisma/schema.prisma'));
const deploy = schema => {
  const result = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', schema], { env: { ...process.env, DATABASE_URL: raw }, stdio: 'inherit' });
  assert.equal(result.status, 0);
};
const db = new PrismaClient({ datasources: { db: { url: raw } } });
try {
  assert.equal((await db.$queryRawUnsafe("SELECT tablename FROM pg_tables WHERE schemaname='public'")).length, 0, 'Use a fresh empty test database');
  deploy(join(directory, 'schema.prisma'));
  const system = await db.users.findFirstOrThrow({ where: { username: 'SYSTEM' } });
  await db.$transaction(async tx => {
    await tx.$executeRawUnsafe("SELECT set_config('app.actor_user_id', $1, true)", String(system.id));
    for (const code of ['ADMIN', 'AUDIT_NO_GRANT']) await tx.roles.create({ data: { code, name: code, created_by: system.id, updated_by: system.id } });
    await tx.warehouses.create({ data: { code: 'AUDIT_UPGRADE', name: 'Preserve me', created_by: system.id, updated_by: system.id } });
  });
  const snapshot = async () => JSON.stringify(await Promise.all([db.users.findMany(), db.warehouses.findMany(), db.roles.findMany()]), (_, value) => typeof value === 'bigint' ? String(value) : value);
  const before = await snapshot();
  deploy('prisma/schema.prisma');
  assert.equal(await snapshot(), before, 'Upgrade preserves users, roles and warehouse data');
  const permission = await db.permissions.findUniqueOrThrow({ where: { code: 'AUDIT_LOG.READ' } });
  assert.equal(permission.is_active, true);
  const grants = await db.role_permissions.findMany({ where: { permission_id: permission.id }, include: { role: true } });
  assert.deepEqual(grants.map(g => g.role.code), ['ADMIN']);
  const indexes = await db.$queryRawUnsafe("SELECT indexname FROM pg_indexes WHERE tablename='audit_logs'");
  assert.equal(indexes.length, 4);
  const constraints = await db.$queryRawUnsafe("SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='public.audit_logs'::regclass AND contype='f'");
  assert.match(constraints[0].definition, /FOREIGN KEY \(user_id\) REFERENCES users\(id\) ON UPDATE CASCADE ON DELETE SET NULL/);
  await db.audit_logs.create({ data: { action: 'GET /public', method: 'GET', endpoint: '/public', status_code: 200, execution_time_ms: 1 } });
  assert.equal(await db.audit_logs.count(), 1, 'Public audit inserts need no actor');
  deploy('prisma/schema.prisma');
  assert.equal(await snapshot(), before);
  console.log('PASS audit migration upgrade, grants, indexes, FK, public insert, repeat deploy');
} finally { await db.$disconnect(); }
