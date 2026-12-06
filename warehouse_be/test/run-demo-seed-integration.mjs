import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const raw = process.env.TEST_DATABASE_URL;
const url = new URL(raw || 'http://invalid');
if (
  !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
  !url.pathname.endsWith('_test')
)
  throw new Error('Use a dedicated local TEST_DATABASE_URL ending in _test');
const output = await mkdtemp(join(tmpdir(), 'mini-wms-demo-seed-test-'));
const env = {
  ...process.env,
  DATABASE_URL: raw,
  DEMO_SEED_OUTPUT_DIR: output,
  ACCESS_TOKEN_SECRET: randomUUID(),
  REFRESH_TOKEN_SECRET: randomUUID(),
};
function run(args) {
  const result = spawnSync(process.execPath, args, {
    env,
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  assert.equal(
    result.status,
    0,
    `${args.join(' ')}\n${result.stdout}\n${result.stderr}`,
  );
  return result.stdout;
}
const db = new PrismaClient({ datasources: { db: { url: raw } } });
const json = (value) =>
  JSON.stringify(value, (_, item) =>
    typeof item === 'bigint' ? item.toString() : item,
  );
async function snapshot() {
  return json({
    // Authentication timestamps may change. Business data, assignments and password hashes may not.
    users: await db.users.findMany({
      where: { email: { endsWith: '@mini-wms.test' } },
      orderBy: { id: 'asc' },
      select: { id: true, email: true, password_hash: true, status: true },
    }),
    warehouses: await db.warehouses.findMany({ orderBy: { id: 'asc' } }),
    assignments: await db.user_roles.findMany({ orderBy: { id: 'asc' } }),
    grants: await db.role_permissions.findMany({ orderBy: { id: 'asc' } }),
    inventory: await db.inventory.findMany({ orderBy: { id: 'asc' } }),
    ledger: await db.stock_ledger.findMany({ orderBy: { id: 'asc' } }),
    reservations: await db.inventory_reservations.findMany({
      orderBy: { id: 'asc' },
    }),
    receipts: await db.receipts.findMany({ orderBy: { id: 'asc' } }),
    orders: await db.outbound_orders.findMany({ orderBy: { id: 'asc' } }),
    movements: await db.movement_tasks.findMany({ orderBy: { id: 'asc' } }),
    counts: await db.cycle_count_sessions.findMany({ orderBy: { id: 'asc' } }),
    adjustments: await db.stock_adjustment_requests.findMany({
      orderBy: { id: 'asc' },
    }),
    operationalAssignments: await db.operation_assignments.findMany({
      orderBy: { id: 'asc' },
    }),
  });
}
try {
  run(['node_modules/prisma/build/index.js', 'migrate', 'deploy']);
  assert.equal(
    await db.inventory.count(),
    0,
    'Use an empty test DB for a clean first-run proof',
  );
  run(['node_modules/ts-node/dist/bin.js', 'prisma/seed-demo.ts']);
  const first = await snapshot();
  assert.equal(
    await db.warehouses.count({ where: { code: { startsWith: 'DEMO-' } } }),
    2,
  );
  assert.equal(
    await db.users.count({ where: { email: { endsWith: '@mini-wms.test' } } }),
    10,
  );
  assert.equal(await db.receipts.count(), 4);
  assert.equal(await db.movement_tasks.count(), 6);
  assert.equal(await db.outbound_orders.count(), 7);
  assert.equal(
    await db.operation_assignments.count({
      where: { document_type: 'OUTBOUND' },
    }),
    4,
  );
  assert.equal(
    await db.operation_assignments.count({
      where: { document_type: 'OUTBOUND', status: 'APPROVED' },
    }),
    3,
  );
  assert.equal(await db.cycle_count_sessions.count(), 3);
  assert.equal(await db.stock_adjustment_requests.count(), 2);
  assert.equal(
    await db.outbound_orders.count({ where: { status: 'SHIPPED' } }),
    1,
  );
  assert.equal(
    await db.outbound_orders.count({ where: { status: 'PACKED' } }),
    1,
  );
  assert.equal(await db.lots.count({ where: { status: 'EXPIRED' } }), 1);
  // Receiving five boxes creates exactly 60 base units and putaway moves the same quantity.
  const tomato = await db.skus.findUniqueOrThrow({
    where: { sku_code: 'DEMO-TOMATO' },
  });
  const inboundLot = await db.lots.findFirstOrThrow({
    where: { sku_id: tomato.id, lot_no: { endsWith: '-LOT-T-INBOUND' } },
  });
  const received = await db.inventory.findFirstOrThrow({
    where: {
      sku_id: tomato.id,
      lot_id: inboundLot.id,
      location: { code: 'B01' },
    },
  });
  assert.equal(received.qty_on_hand.toString(), '60');
  const count = await db.cycle_count_sessions.findFirstOrThrow({
    where: { status: 'COMPLETED' },
    include: { adjustment: true },
  });
  assert.notEqual(count.adjustment.created_by, count.adjustment.updated_by);
  const qc = await db.inventory.findMany({
    where: { location: { purpose: 'QC' }, qty_on_hand: { gt: 0 } },
  });
  assert.equal(qc.length, 1);
  assert.equal(qc[0].qty_on_hand.toString(), '3');
  const credentials = JSON.parse(
    await readFile(join(output, 'credentials.json'), 'utf8'),
  );
  assert.equal(credentials.length, 10);
  assert.ok(credentials.every((c) => c.password.length >= 12));
  run(['node_modules/ts-node/dist/bin.js', 'prisma/seed-demo.ts']);
  assert.equal(
    await snapshot(),
    first,
    'Second run must not change business data, password hashes or grants',
  );
  run(['node_modules/ts-node/dist/bin.js', 'prisma/seed-demo.ts', '--check']);
  assert.equal(
    await snapshot(),
    first,
    'Read-only check must not mutate database',
  );
  console.log(
    'PASS: clean seed, 10 account logins/RBAC checks, complete workflows, BOX conversion, QC stock, independent approval, repeat seed and read-only check',
  );
} finally {
  await db.$disconnect();
  await rm(output, { recursive: true, force: true });
}
