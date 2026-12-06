import { INestApplication } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  OperationsCoreService,
  Tx,
} from '../src/modules/modules-api/operations/operations-core.service';
import { PrismaService } from '../src/modules/modules-system/prisma/prisma.service';
import { RequestContextService } from '../src/modules/modules-system/request-context/request-context.service';

export async function benchmarkOperations(
  app: INestApplication,
  db: PrismaService,
  context: RequestContextService,
  fixture: {
    warehouse: number;
    otherWarehouse: number;
    source: number;
    target: number;
    recv: number;
    staging: number;
    sku: number;
    lot: number;
    actor: bigint;
  },
) {
  const core = app.get(OperationsCoreService);
  const scope = {
    actorId: fixture.actor,
    warehouseScope: { kind: 'global' as const, warehouseIds: [] as bigint[] },
  };
  const wh = BigInt(fixture.warehouse),
    other = BigInt(fixture.otherWarehouse);
  const audit = { created_by: fixture.actor, updated_by: fixture.actor };
  const remote = await db.withActor(fixture.actor, async (tx) => {
    let parent: bigint | null = null;
    for (const kind of ['ZONE', 'AISLE', 'RACK']) {
      const row = await tx.locations.create({
        data: {
          ...audit,
          warehouse_id: other,
          location_type: kind,
          code: `BENCH-${kind}`,
          parent_id: parent,
        },
      });
      parent = row.id;
    }
    return Promise.all(
      ['FROM', 'TO'].map((code) =>
        tx.locations.create({
          data: {
            ...audit,
            warehouse_id: other,
            location_type: 'BIN',
            code: `BENCH-${code}`,
            parent_id: parent,
            purpose: 'STORAGE',
          },
        }),
      ),
    );
  });
  const qty = new Prisma.Decimal('0.0001');
  const move = (
    tx: Tx,
    actor: bigint,
    warehouseId: bigint,
    from: bigint,
    to: bigint,
    key: string,
  ) =>
    core.move(
      tx,
      actor,
      { warehouseId, code: 'TRANSFER', no: key, lineId: key },
      from,
      to,
      BigInt(fixture.sku),
      BigInt(fixture.lot),
      qty,
      key,
    );
  await context.run(scope, () =>
    core.write(
      wh,
      async (tx, actor) => {
        await core.move(
          tx,
          actor,
          {
            warehouseId: wh,
            destinationWarehouseId: other,
            code: 'TRANSFER',
            no: randomUUID(),
            lineId: 'seed',
          },
          BigInt(fixture.source),
          remote[0].id,
          BigInt(fixture.sku),
          BigInt(fixture.lot),
          new Prisma.Decimal(2),
          randomUUID(),
        );
      },
      [other],
    ),
  );
  const original = db.withActor.bind(db);
  let lockWaits: number[] = [];
  // Observe only the real coordinator's advisory-lock calls, without changing production code.
  const observer = jest
    .spyOn(db, 'withActor')
    .mockImplementation((actor, operation) =>
      original(actor, (tx) =>
        operation(
          new Proxy(tx, {
            get(target, property) {
              if (property === '$queryRaw')
                return async (...args: unknown[]) => {
                  const lock =
                    Array.isArray(args[0]) &&
                    String(args[0][0]).includes('pg_advisory_xact_lock') &&
                    typeof args[1] === 'string' &&
                    args[1].startsWith('wms-operations:');
                  const start = performance.now();
                  const result = await Reflect.apply(
                    target.$queryRaw,
                    target,
                    args,
                  );
                  if (lock) lockWaits.push(performance.now() - start);
                  return result;
                };
              const value = Reflect.get(target, property);
              return typeof value === 'function' ? value.bind(target) : value;
            },
          }),
        ),
      ),
    );
  const percentile = (values: number[], p: number) =>
    [...values].sort((a, b) => a - b)[
      Math.max(0, Math.ceil(values.length * p) - 1)
    ] ?? 0;
  const rows: Array<Record<string, unknown>> = [];
  const run = async (
    name: string,
    pick: (i: number) => [bigint, bigint, bigint],
  ) => {
    const latencies: number[] = [];
    const historySize = await db.stock_ledger.count();
    lockWaits = [];
    let next = 0,
      errors = 0;
    const start = performance.now();
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        while (next < 32) {
          const index = next++;
          const [warehouseId, from, to] = pick(index);
          const started = performance.now();
          try {
            await context.run(scope, () =>
              core.write(warehouseId, async (tx, actor) => {
                await move(tx, actor, warehouseId, from, to, randomUUID());
                await move(tx, actor, warehouseId, to, from, randomUUID());
              }),
            );
          } catch {
            errors++;
          }
          latencies.push(performance.now() - started);
        }
      }),
    );
    const elapsed = performance.now() - start;
    const differences = await db.$queryRaw<
      Array<{ id: bigint }>
    >`SELECT i.id FROM inventory i LEFT JOIN stock_ledger l ON l.warehouse_id=i.warehouse_id AND l.location_id=i.location_id AND l.sku_id=i.sku_id AND l.lot_id IS NOT DISTINCT FROM i.lot_id WHERE i.warehouse_id IN (${wh}, ${other}) GROUP BY i.id HAVING i.qty_on_hand <> COALESCE(SUM(l.qty_change),0) OR i.qty_on_hand < 0 OR i.qty_reserved > i.qty_on_hand`;
    expect(differences).toEqual([]);
    expect(errors).toBe(0);
    rows.push({
      scenario: name,
      operations: 32,
      concurrency: 8,
      historySize,
      p50Ms: +percentile(latencies, 0.5).toFixed(2),
      p95Ms: +percentile(latencies, 0.95).toFixed(2),
      lockP50Ms: +percentile(lockWaits, 0.5).toFixed(2),
      lockP95Ms: +percentile(lockWaits, 0.95).toFixed(2),
      operationsPerSecond: +(32 / (elapsed / 1000)).toFixed(2),
      conflicts: errors,
      automaticRetries: 0,
      ledgerDifferences: differences.length,
    });
  };
  try {
    const local: [bigint, bigint, bigint] = [
      wh,
      BigInt(fixture.source),
      BigInt(fixture.target),
    ];
    await run('same inventory', () => local);
    await run('different BINs, same warehouse', (i) =>
      i % 2 ? [wh, BigInt(fixture.recv), BigInt(fixture.staging)] : local,
    );
    await run('different warehouses', (i) =>
      i % 2 ? [other, remote[0].id, remote[1].id] : local,
    );
    // Grow the real append-only history through the coordinator, outside the timed samples.
    for (let batch = 0; batch < 500; batch++)
      await context.run(scope, () =>
        core.write(wh, async (tx, actor) => {
          for (let index = 0; index < 2; index++) {
            await move(tx, actor, wh, local[1], local[2], randomUUID());
            await move(tx, actor, wh, local[2], local[1], randomUUID());
          }
        }),
      );
    await run('same inventory, larger history', () => local);
  } finally {
    observer.mockRestore();
  }
  const reconciliationPlan = await db.$queryRaw`
    EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
    SELECT i.id FROM inventory i LEFT JOIN stock_ledger l
    ON l.warehouse_id=i.warehouse_id AND l.location_id=i.location_id AND l.sku_id=i.sku_id AND l.lot_id IS NOT DISTINCT FROM i.lot_id
    WHERE i.warehouse_id IN (${wh}, ${other}) GROUP BY i.id
    HAVING i.qty_on_hand <> COALESCE(SUM(l.qty_change),0) OR i.qty_on_hand < 0 OR i.qty_reserved > i.qty_on_hand`;
  const output = resolve(
    process.env.WMS_BENCHMARK_OUTPUT || 'docs-local/operations-benchmark.json',
  );
  await mkdir(resolve(output, '..'), { recursive: true });
  await writeFile(
    output,
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        environment: {
          node: process.version,
          database: new URL(process.env.TEST_DATABASE_URL!).pathname,
          policy:
            'Existing warehouse advisory lock; real paired ledger round trips; no retry or lock change',
        },
        rows,
        reconciliationPlan,
      },
      null,
      2,
    ),
  );
}
