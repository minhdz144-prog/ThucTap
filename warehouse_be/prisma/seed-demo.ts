import 'dotenv/config';
import { NestFactory, Reflector } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as request from 'supertest';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AppModule } from '../src/app.module';
import { ProtectGuard } from '../src/common/protect/protect.guard';
import { AUTH_POLICY } from '../src/common/constant';
import { PERMISSION_DEFINITIONS } from '../src/common/constant/permission.constant';
import { PrismaService } from '../src/modules/modules-system/prisma/prisma.service';
import { TokenService } from '../src/modules/modules-system/token/token.service';
import {
  businessToday,
  addCalendarDays,
} from '../src/modules/modules-api/operations/expiry-date';
import { minimumShelfLifeDays } from '../src/modules/modules-api/operations/lot-policy';
import { DEMO_ACCOUNTS, demoRunDate } from './demo-policy';

type Key = (typeof DEMO_ACCOUNTS)[number]['key'];
type RecordView = Record<string, any>;
type DemoCredential = {
  email: string;
  password: string;
  name: string;
  role: string;
  scope: string;
};
const output = resolve(
  process.env.DEMO_SEED_OUTPUT_DIR || 'docs-local/demo-seed',
);
const runId =
  process.env.DEMO_RUN_ID ||
  businessToday().toISOString().slice(0, 10).replace(/-/g, '');
const day = demoRunDate(runId);
const prefix = `DEMO-${runId}`;
const date = (offset: number) =>
  addCalendarDays(day, offset).toISOString().slice(0, 10);
const delivery = `${date(1)}T10:00:00+07:00`;
let app: INestApplication;
let db: PrismaService;
let hcm: number;
let dn: number;
const users: Partial<Record<Key, bigint>> = {};
const tokens: Partial<Record<Key, string>> = {};
const bins: Record<string, number> = {};
const skus: Record<string, number> = {};
const units: Record<string, number> = {};
const suppliers: number[] = [];
const checks: string[] = [];

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(`Demo verification failed: ${message}`);
}
async function api(
  key: Key,
  method: 'get' | 'post',
  path: string,
  body: object = {},
  warehouse = hcm,
  expected?: number,
): Promise<RecordView> {
  const call = request(app.getHttpServer())
    [method](`/api/${path}`)
    .set('Authorization', `Bearer ${tokens[key]}`)
    .set('X-Warehouse-Id', String(warehouse));
  if (path !== 'users') call.query({ warehouseId: warehouse });
  const response = await (method === 'post' ? call.send(body) : call);
  if (expected !== undefined) {
    assert(
      response.status === expected,
      `${key} ${method} ${path}: expected ${expected}, got ${response.status} ${JSON.stringify(response.body)}`,
    );
    return response.body;
  }
  if (response.status >= 300)
    throw new Error(
      `${key} ${method} ${path}: ${response.status} ${JSON.stringify(response.body)}`,
    );
  return response.body.data;
}

async function catalog(): Promise<DemoCredential[]> {
  const system = await db.users.findFirstOrThrow({
    where: { username: { equals: 'SYSTEM', mode: 'insensitive' } },
  });
  let previous: DemoCredential[] = [];
  try {
    previous = JSON.parse(
      await readFile(resolve(output, 'credentials.json'), 'utf8'),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const configured = process.env.DEMO_SEED_PASSWORD;
  if (configured && configured.length < AUTH_POLICY.SEED_PASSWORD_MIN_LENGTH)
    throw new Error(
      `DEMO_SEED_PASSWORD requires at least ${AUTH_POLICY.SEED_PASSWORD_MIN_LENGTH} characters`,
    );
  const generated = configured || `Demo!${randomBytes(9).toString('hex')}`;
  const credentials: DemoCredential[] = [];
  await db.withActor(system.id, async (tx) => {
    const audit = { created_by: system.id, updated_by: system.id };
    const warehouseIds: Record<string, bigint> = {};
    for (const [scope, code, name] of [
      ['HCM', 'DEMO-HCM', 'Kho Demo TP.HCM'],
      ['DN', 'DEMO-DN', 'Kho Demo Đà Nẵng'],
    ]) {
      const wh = await tx.warehouses.upsert({
        where: { code },
        update: {},
        create: {
          ...audit,
          code,
          name,
          address: `Địa chỉ mẫu ${scope}`,
          status: 'ACTIVE',
        },
      });
      warehouseIds[scope] = wh.id;
    }
    hcm = Number(warehouseIds.HCM);
    dn = Number(warehouseIds.DN);
    for (const definition of PERMISSION_DEFINITIONS)
      await tx.permissions.upsert({
        where: { code: definition.code },
        update: {},
        create: { ...audit, ...definition },
      });
    const permissions = await tx.permissions.findMany();
    for (const account of DEMO_ACCOUNTS) {
      const role = await tx.roles.upsert({
        where: { code: account.role },
        update: {},
        create: {
          ...audit,
          code: account.role,
          name:
            account.role === 'ADMIN' ? 'System Administrator' : account.name,
          description: `Vai trò demo: ${account.permissions.join(', ')}`,
        },
      });
      assert(
        role.is_active,
        `${account.role} is inactive; preserve the existing policy`,
      );
      for (const code of account.permissions) {
        const permission = permissions.find((p) => p.code === code);
        assert(
          permission?.is_active,
          `${code} is disabled; preserve the existing policy`,
        );
        await tx.role_permissions.upsert({
          where: {
            role_id_permission_id: {
              role_id: role.id,
              permission_id: permission.id,
            },
          },
          update: {},
          create: { ...audit, role_id: role.id, permission_id: permission.id },
        });
      }
      const email = `demo.${account.key}@mini-wms.test`;
      const existing = await tx.users.findUnique({ where: { email } });
      // Existing passwords and user status are never reset by this seed.
      const saved = previous.find((c) => c.email === email);
      const password = existing ? saved?.password || configured : generated;
      assert(
        password,
        `Credentials for ${email} are missing; supply its current DEMO_SEED_PASSWORD`,
      );
      if (existing)
        assert(
          existing.username === `demo.${account.key}` &&
            existing.status === 'ACTIVE' &&
            !existing.is_deleted &&
            (await bcrypt.compare(password, existing.password_hash || '')),
          `${email} already exists with different credentials/status`,
        );
      const user =
        existing ||
        (await tx.users.create({
          data: {
            ...audit,
            email,
            username: `demo.${account.key}`,
            full_name: account.name,
            status: 'ACTIVE',
            password_hash: await bcrypt.hash(
              password,
              AUTH_POLICY.BCRYPT_ROUNDS,
            ),
          },
        }));
      const warehouseId =
        account.scope === 'GLOBAL' ? null : warehouseIds[account.scope];
      const assignments = await tx.user_roles.findMany({
        where: { user_id: user.id },
      });
      assert(
        assignments.every(
          (a) =>
            a.role_id === role.id &&
            a.warehouse_id === warehouseId &&
            a.is_active &&
            !a.expires_at,
        ),
        `${email} has unexpected assignments; do not silently broaden access`,
      );
      if (!assignments.length)
        await tx.user_roles.create({
          data: {
            ...audit,
            user_id: user.id,
            role_id: role.id,
            warehouse_id: warehouseId,
          },
        });
      users[account.key] = user.id;
      credentials.push({
        email,
        password,
        name: account.name,
        role: account.role,
        scope: account.scope,
      });
    }
  });
  // Persist newly generated credentials before any later step can fail.
  await mkdir(output, { recursive: true, mode: 0o700 });
  await writeFile(
    resolve(output, 'credentials.json'),
    JSON.stringify(credentials, null, 2),
    { mode: 0o600 },
  );
  await chmod(resolve(output, 'credentials.json'), 0o600);
  await db.withActor(users.admin!, async (tx) => {
    const audit = { created_by: users.admin!, updated_by: users.admin! };
    for (const warehouseId of [hcm, dn]) {
      const whCode = warehouseId === hcm ? 'DEMO-HCM' : 'DEMO-DN';
      let parent: bigint | null = null;
      let fullPath = whCode;
      for (const [code, type] of [
        ['ZONE-A', 'ZONE'],
        ['AISLE-A', 'AISLE'],
        ['RACK-A', 'RACK'],
      ]) {
        fullPath += `/${code}`;
        const location = await tx.locations.upsert({
          where: {
            warehouse_id_code: { warehouse_id: BigInt(warehouseId), code },
          },
          update: {},
          create: {
            ...audit,
            warehouse_id: BigInt(warehouseId),
            code,
            location_type: type,
            parent_id: parent,
            full_path: fullPath,
            purpose: 'STORAGE',
            is_pickable: false,
          },
        });
        parent = location.id;
      }
      const definitions =
        warehouseId === hcm
          ? [
              ['RECV-01', 'RECV'],
              ['STAGING-01', 'STAGING'],
              ['QC-01', 'QC'],
              ['DAMAGED-01', 'DAMAGED'],
              ['A01', 'STORAGE'],
              ['B01', 'STORAGE'],
              ['C01', 'STORAGE'],
              ['NEAR-01', 'NEAR_EXPIRY'],
              ['EXPIRED-01', 'EXPIRED'],
              ...[
                'COUNT-DONE',
                'COUNT-PENDING',
                'COUNT-ACTIVE',
                'ADJUST-DONE',
                'ADJUST-PENDING',
              ].map((code) => [`${code}-${runId}`, 'STORAGE']),
            ]
          : [['A01', 'STORAGE']];
      for (const [code, purpose] of definitions) {
        if (code === 'NEAR-01' || code === 'EXPIRED-01') {
          await tx.locations.updateMany({
            where: {
              warehouse_id: BigInt(warehouseId),
              code,
              purpose: 'STORAGE',
            },
            data: {
              purpose,
              is_pickable: purpose === 'NEAR_EXPIRY',
              updated_by: audit.updated_by,
            },
          });
        }
        const location = await tx.locations.upsert({
          where: {
            warehouse_id_code: { warehouse_id: BigInt(warehouseId), code },
          },
          update: {},
          create: {
            ...audit,
            warehouse_id: BigInt(warehouseId),
            parent_id: parent,
            code,
            location_type: 'BIN',
            full_path: `${fullPath}/${code}`,
            purpose,
            is_pickable: ['STORAGE', 'NEAR_EXPIRY'].includes(purpose),
            max_weight: 10000,
            max_volume: 100,
          },
        });
        assert(
          location.is_active &&
            location.purpose === purpose &&
            location.is_pickable ===
              ['STORAGE', 'NEAR_EXPIRY'].includes(purpose),
          `${whCode}/${code} was changed; do not overwrite location settings`,
        );
        bins[warehouseId === hcm ? code : `DN-${code}`] = Number(location.id);
      }
    }
    for (const [code, name, type] of [
      ['KG', 'Kilogram', 'WEIGHT'],
      ['BOX', 'Thùng', 'PACK'],
      ['EA', 'Cái', 'COUNT'],
    ]) {
      const unit = await tx.uoms.upsert({
        where: { code },
        update: {},
        create: {
          ...audit,
          code,
          name,
          uom_type: type,
          decimal_scale: code === 'KG' ? 4 : 0,
        },
      });
      units[code] = Number(unit.id);
    }
    const categories: Record<string, bigint> = {};
    for (const [code, name] of [
      ['DEMO-VEG', 'Rau củ Demo'],
      ['DEMO-PACK', 'Vật tư đóng gói Demo'],
    ])
      categories[code] = (
        await tx.categories.upsert({
          where: { code },
          update: {},
          create: { ...audit, code, name },
        })
      ).id;
    for (const [code, name] of [
      ['DEMO-SUP-DL', 'Nông trại Đà Lạt Demo'],
      ['DEMO-SUP-MT', 'Hợp tác xã Miền Tây Demo'],
    ])
      suppliers.push(
        Number(
          (
            await tx.suppliers.upsert({
              where: { code },
              update: {},
              create: {
                ...audit,
                code,
                name,
                contact_name: 'Liên hệ Demo',
                contact_phone: '0900000000',
                contact_email: `${code.toLowerCase()}@example.test`,
              },
            })
          ).id,
        ),
      );
    for (const [key, name] of [
      ['TOMATO', 'Cà chua Đà Lạt Demo'],
      ['CARROT', 'Cà rốt Đà Lạt Demo'],
      ['POTATO', 'Khoai tây Đà Lạt Demo'],
      ['LETTUCE', 'Xà lách Demo'],
      ['BAG', 'Túi đóng gói Demo'],
    ]) {
      const tracked = key !== 'BAG';
      const sku = await tx.skus.upsert({
        where: { sku_code: `DEMO-${key}` },
        update: {},
        create: {
          ...audit,
          sku_code: `DEMO-${key}`,
          name,
          category_id: categories[tracked ? 'DEMO-VEG' : 'DEMO-PACK'],
          status: 'ACTIVE',
          is_lot_tracked: tracked,
          is_expiry_tracked: tracked,
          is_catch_weight: key === 'TOMATO',
          default_shelf_life_days: tracked ? 21 : null,
          weight_per_base_unit: tracked ? 1 : 0.02,
          volume_per_base_unit: tracked ? 0.001 : 0.0001,
        },
      });
      assert(
        sku.status === 'ACTIVE' && sku.is_lot_tracked === tracked,
        `${sku.sku_code} metadata changed`,
      );
      skus[key] = Number(sku.id);
      const skuUnits = [
        [tracked ? units.KG : units.EA, 1, true],
        ...(key === 'TOMATO' || key === 'CARROT'
          ? [[units.BOX, 12, false]]
          : []),
      ] as [number, number, boolean][];
      for (const [uomId, factor, isBase] of skuUnits) {
        const mapping = await tx.sku_uoms.upsert({
          where: { sku_id_uom_id: { sku_id: sku.id, uom_id: BigInt(uomId) } },
          update: {},
          create: {
            ...audit,
            sku_id: sku.id,
            uom_id: BigInt(uomId),
            is_base: isBase,
            factor_to_base: factor,
            conversion_type: 'FIXED',
          },
        });
        assert(
          mapping.is_active &&
            mapping.is_base === isBase &&
            mapping.factor_to_base?.equals(factor),
          `${sku.sku_code} unit configuration changed`,
        );
        await tx.sku_barcodes.upsert({
          where: { barcode: `DEMO-${key}-${isBase ? 'BASE' : 'BOX'}` },
          update: {},
          create: {
            ...audit,
            sku_uom_id: mapping.id,
            barcode: `DEMO-${key}-${isBase ? 'BASE' : 'BOX'}`,
            barcode_type: 'CODE128',
            is_primary: true,
          },
        });
      }
      for (const [index, supplierId] of suppliers.entries())
        await tx.sku_suppliers.upsert({
          where: {
            sku_id_supplier_id: {
              sku_id: sku.id,
              supplier_id: BigInt(supplierId),
            },
          },
          update: {},
          create: {
            ...audit,
            sku_id: sku.id,
            supplier_id: BigInt(supplierId),
            supplier_sku_code: `SUP-${key}`,
            purchase_price: key === 'BAG' ? 500 : 18000 + index * 1000,
            is_preferred: index === 0,
          },
        });
    }
  });
  return credentials;
}

async function load(): Promise<void> {
  hcm = Number(
    (await db.warehouses.findUniqueOrThrow({ where: { code: 'DEMO-HCM' } })).id,
  );
  dn = Number(
    (await db.warehouses.findUniqueOrThrow({ where: { code: 'DEMO-DN' } })).id,
  );
  for (const account of DEMO_ACCOUNTS) {
    const user = await db.users.findUniqueOrThrow({
      where: { email: `demo.${account.key}@mini-wms.test` },
    });
    users[account.key] = user.id;
    tokens[account.key] = app
      .get(TokenService)
      .createTokens(user.id.toString(), user.token_version).accessToken;
  }
  for (const location of await db.locations.findMany({
    where: {
      warehouse_id: { in: [BigInt(hcm), BigInt(dn)] },
      location_type: 'BIN',
    },
  }))
    bins[
      Number(location.warehouse_id) === hcm
        ? location.code
        : `DN-${location.code}`
    ] = Number(location.id);
  for (const sku of await db.skus.findMany({
    where: { sku_code: { startsWith: 'DEMO-' } },
  }))
    skus[sku.sku_code.slice(5)] = Number(sku.id);
}

const lotNo = (suffix: string) => `${prefix}-LOT-${suffix}`;
async function lot(key: string, suffix: string) {
  return Number(
    (
      await db.lots.findUniqueOrThrow({
        where: {
          sku_id_lot_no: { sku_id: BigInt(skus[key]), lot_no: lotNo(suffix) },
        },
      })
    ).id,
  );
}
async function stock(bin: string, key: string, suffix?: string) {
  return db.inventory.findFirstOrThrow({
    where: {
      location_id: BigInt(bins[bin]),
      sku_id: BigInt(skus[key]),
      lot_id: suffix ? BigInt(await lot(key, suffix)) : null,
    },
  });
}

async function opening(): Promise<void> {
  const fresh = minimumShelfLifeDays() + 2;
  for (const [warehouse, suffix] of [
    [hcm, 'HCM'],
    [dn, 'DN'],
  ] as const) {
    const batchCode = `${prefix}-OPEN-${suffix}`;
    if (
      await db.opening_stock_batches.findUnique({
        where: { batch_code: batchCode },
      })
    )
      continue;
    const rows: [string, string, string | undefined, number, number][] =
      warehouse === hcm
        ? [
            ['TOMATO', 'A01', 'T-EARLY', 80, fresh],
            ['TOMATO', 'A01', 'T-LATE', 200, 21],
            ['TOMATO', 'NEAR-01', 'T-NEAR', 10, 1],
            ['TOMATO', 'EXPIRED-01', 'T-EXPIRED', 8, -1],
            ['CARROT', 'A01', 'C-FRESH', 120, 21],
            ['POTATO', 'A01', 'P-FRESH', 150, 28],
            ['LETTUCE', 'A01', 'L-FRESH', 60, 14],
            ['BAG', 'A01', undefined, 200, 0],
            ...['DONE', 'PENDING', 'ACTIVE'].map(
              (s): [string, string, string, number, number] => [
                'CARROT',
                `COUNT-${s}-${runId}`,
                `C-COUNT-${s}`,
                10,
                28,
              ],
            ),
            ...['DONE', 'PENDING'].map(
              (s): [string, string, string, number, number] => [
                'POTATO',
                `ADJUST-${s}-${runId}`,
                `P-ADJUST-${s}`,
                20,
                28,
              ],
            ),
          ]
        : [['CARROT', 'DN-A01', 'C-DN', 50, 21]];
    await api(
      'counter',
      'post',
      'inbound/opening-stock',
      {
        batchCode,
        warehouseId: warehouse,
        items: rows.map(([key, bin, suffix, quantity, expiry]) => ({
          skuId: skus[key],
          locationId: bins[bin],
          quantity,
          ...(suffix
            ? {
                lotNo: lotNo(suffix),
                manufacturedAt: date(-3),
                expiryDate: date(expiry),
              }
            : {}),
        })),
      },
      warehouse,
      warehouse === dn ? 403 : undefined,
    );
    if (warehouse === dn)
      await api(
        'admin',
        'post',
        'inbound/opening-stock',
        {
          batchCode,
          warehouseId: warehouse,
          items: rows.map(([key, bin, suffix, quantity, expiry]) => ({
            skuId: skus[key],
            locationId: bins[bin],
            quantity,
            lotNo: lotNo(suffix!),
            manufacturedAt: date(-3),
            expiryDate: date(expiry),
          })),
        },
        warehouse,
      );
  }
  const expired = await lot('TOMATO', 'T-EXPIRED');
  await db.withActor(users.admin!, (tx) =>
    tx.lots.updateMany({
      where: { id: BigInt(expired), status: 'ACTIVE' },
      data: { status: 'EXPIRED', updated_by: users.admin! },
    }),
  );
}

async function receipt(
  suffix: string,
  items: { key: string; qty: number; unit: string; lot: string }[],
  mode: 'CONFIRMED' | 'DRAFT' | 'CANCELLED',
): Promise<RecordView> {
  const no = `${prefix}-GRN-${suffix}`;
  let existing = await db.receipts.findUnique({ where: { receipt_no: no } });
  if (!existing) {
    await api('inbound', 'post', 'inbound/receipts', {
      warehouseId: hcm,
      supplierId: suppliers[0],
      receiptNo: no,
      note: `Demo ${suffix}: dữ liệu tạo qua nghiệp vụ nhận hàng`,
      items: items.map((i) => ({
        skuId: skus[i.key],
        uomId: units[i.unit],
        expectedQuantity: i.qty,
        lotNo: lotNo(i.lot),
        manufacturedAt: date(-1),
        expiryDate: date(21),
      })),
    });
    existing = await db.receipts.findUniqueOrThrow({
      where: { receipt_no: no },
    });
  }
  const view = await api('inbound', 'get', `inbound/receipts/${existing.id}`);
  if (existing.status === 'DRAFT' && mode === 'CONFIRMED')
    await api('inbound', 'post', 'inbound/receipts/confirm', {
      warehouseId: hcm,
      receiptId: Number(existing.id),
      receivedItems: view.items.map((i: RecordView) => ({
        lineId: i.id,
        skuId: i.skuId,
        uomId: i.uomId,
        receivedQuantity: Number(i.expectedQuantity),
        lotNo: i.lotNo,
        manufacturedAt: date(-1),
        expiryDate: date(21),
        locationId: bins['RECV-01'],
      })),
    });
  if (existing.status === 'DRAFT' && mode === 'CANCELLED')
    await api('inbound', 'post', 'inbound/receipts/cancel', {
      warehouseId: hcm,
      receiptId: Number(existing.id),
    });
  return api('inbound', 'get', `inbound/receipts/${existing.id}`);
}

async function movement(
  kind: 'PUTAWAY' | 'TRANSFER',
  suffix: string,
  items: RecordView[],
  state: string,
  receiptId?: number,
): Promise<void> {
  const no = `${prefix}-${kind === 'PUTAWAY' ? 'PA' : 'TR'}-${suffix}`;
  const path =
    kind === 'PUTAWAY' ? 'inbound/putaway/tasks' : 'transfer/requests';
  const key: Key = kind === 'PUTAWAY' ? 'inbound' : 'counter';
  const existing = await db.movement_tasks.findUnique({
    where: { task_no: no },
  });
  if (existing) return; // Interactive documents retain any changes made during the demo.
  const task = await api(key, 'post', path, {
    warehouseId: hcm,
    taskNo: no,
    receiptId,
    note: `Demo ${suffix}`,
    items,
  });
  if (state === 'IN_PROGRESS')
    await api(key, 'post', `${path}/${task.id}/start`);
  if (state === 'CONFIRMED')
    await api(key, 'post', `${path}/${task.id}/confirm`);
}

async function inbound(): Promise<void> {
  const received = await receipt(
    'DONE',
    [
      { key: 'TOMATO', qty: 5, unit: 'BOX', lot: 'T-INBOUND' },
      { key: 'CARROT', qty: 3, unit: 'BOX', lot: 'C-INBOUND' },
    ],
    'CONFIRMED',
  );
  const item = async (
    key: string,
    suffix: string,
    from: string,
    to: string,
    quantity: number,
    unit = 'KG',
  ) => ({
    skuId: skus[key],
    lotId: await lot(key, suffix),
    fromLocationId: bins[from],
    toLocationId: bins[to],
    quantity,
    uomId: units[unit],
  });
  await movement(
    'PUTAWAY',
    'DONE',
    [
      await item('TOMATO', 'T-INBOUND', 'RECV-01', 'B01', 5, 'BOX'),
      await item('CARROT', 'C-INBOUND', 'RECV-01', 'B01', 3, 'BOX'),
    ],
    'CONFIRMED',
    received.id,
  );
  const pending = await receipt(
    'QUEUE',
    [
      { key: 'TOMATO', qty: 2, unit: 'BOX', lot: 'T-QUEUE' },
      { key: 'POTATO', qty: 20, unit: 'KG', lot: 'P-QUEUE' },
    ],
    'CONFIRMED',
  );
  await movement(
    'PUTAWAY',
    'WAIT',
    [
      await item('TOMATO', 'T-QUEUE', 'RECV-01', 'B01', 1, 'BOX'),
      await item('POTATO', 'P-QUEUE', 'RECV-01', 'B01', 20),
    ],
    'REQUESTED',
    pending.id,
  );
  await movement(
    'PUTAWAY',
    'WORK',
    [await item('TOMATO', 'T-QUEUE', 'RECV-01', 'C01', 1, 'BOX')],
    'IN_PROGRESS',
    pending.id,
  );
  await receipt(
    'DRAFT',
    [{ key: 'CARROT', qty: 4, unit: 'BOX', lot: 'C-DRAFT' }],
    'DRAFT',
  );
  await receipt(
    'CANCEL',
    [{ key: 'LETTUCE', qty: 20, unit: 'KG', lot: 'L-CANCEL' }],
    'CANCELLED',
  );
  await movement(
    'TRANSFER',
    'DONE',
    [await item('CARROT', 'C-INBOUND', 'B01', 'C01', 10)],
    'CONFIRMED',
  );
  await movement(
    'TRANSFER',
    'WAIT',
    [await item('POTATO', 'P-FRESH', 'A01', 'C01', 10)],
    'REQUESTED',
  );
  await movement(
    'TRANSFER',
    'WORK',
    [await item('LETTUCE', 'L-FRESH', 'A01', 'C01', 5)],
    'IN_PROGRESS',
  );
}

async function order(
  suffix: string,
  items: { key: string; qty: number; unit?: string }[],
  stage: string,
): Promise<RecordView> {
  const no = `${prefix}-SO-${suffix}`;
  const existing = await db.outbound_orders.findUnique({
    where: { order_no: no },
  });
  if (existing) return api('outbound', 'get', `outbound/orders/${existing.id}`);
  const view = await api('outbound', 'post', 'outbound/orders', {
    orderNo: no,
    warehouseId: hcm,
    customerName: `Siêu thị Demo ${suffix}`,
    customerPhone: '0900000001',
    shippingAddress: '123 Đường Demo, TP.HCM',
    deliveryDate: delivery,
    note: `Demo ${suffix}`,
    items: items.map((i) => ({
      skuId: skus[i.key],
      quantity: i.qty,
      uomId: units[i.unit || (i.key === 'BAG' ? 'EA' : 'KG')],
    })),
  });
  if (stage === 'DRAFT') return view;
  if (stage === 'CANCELLED') {
    await api('outbound', 'post', `outbound/orders/${view.id}/cancel`);
    return view;
  }
  const plan = await api('outbound', 'post', 'outbound/allocate', {
    warehouseId: hcm,
    orderNo: no,
  });
  if (stage === 'SHORTAGE') return view;
  const allocations = plan.items.flatMap((i: RecordView) => i.allocations);
  await api('outbound', 'post', 'outbound/reserve', {
    warehouseId: hcm,
    orderNo: no,
    allocations: allocations.map((a: RecordView) => ({
      inventoryId: a.inventoryId,
      quantity: a.allocatedQuantity,
    })),
  });
  await api('picker', 'post', `operations/assignments/${view.id}`, {
    warehouseId: hcm,
    documentType: 'OUTBOUND',
    assignedTo: Number(users.picker),
  });
  if (stage === 'RESERVED') return view;
  await api('manager', 'post', `operations/assignments/${view.id}/review`, {
    warehouseId: hcm,
    documentType: 'OUTBOUND',
    approve: true,
  });
  await api('picker', 'post', 'outbound/pick-tasks', {
    warehouseId: hcm,
    orderNo: no,
    assignedTo: Number(users.picker),
  });
  await api('picker', 'post', 'outbound/confirm-pick', {
    warehouseId: hcm,
    orderNo: no,
    stagingLocationId: bins['STAGING-01'],
    requestKey: randomUUID(),
    picks: allocations.map((a: RecordView) => ({
      allocationId: a.allocationId,
      inventoryId: a.inventoryId,
      pickedQuantity:
        stage === 'PICKING' ? a.allocatedQuantity / 2 : a.allocatedQuantity,
    })),
  });
  if (stage === 'PICKING') return view;
  for (const line of view.items)
    if (Number(line.skuId) === skus.TOMATO)
      await api('picker', 'post', 'outbound/catch-weight', {
        warehouseId: hcm,
        orderNo: no,
        lineId: Number(line.lineId),
        skuId: skus.TOMATO,
        uomId: units.KG,
        theoreticalQuantity: Number(line.baseQuantity),
        actualWeight: Number(line.baseQuantity),
      });
  const pack = await api('picker', 'post', 'outbound/packages', {
    warehouseId: hcm,
    orderNo: no,
    packageNo: `${prefix}-PKG-${suffix}`,
    weight: allocations.reduce(
      (total: number, a: RecordView) => total + a.allocatedQuantity,
      0,
    ),
    label: `Kiện hàng Demo ${suffix}`,
    items: allocations.map((a: RecordView) => ({
      allocationId: a.allocationId,
      quantity: a.allocatedQuantity,
    })),
  });
  await api('picker', 'post', `outbound/packages/${pack.id}/confirm`);
  if (stage === 'PACKED') return view;
  const shippingItems = new Map<string, RecordView>();
  for (const a of allocations) {
    const inventory = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(a.inventoryId) },
    });
    const identity = `${inventory.sku_id}:${inventory.lot_id}`;
    const old = shippingItems.get(identity);
    shippingItems.set(identity, {
      skuId: Number(inventory.sku_id),
      lotId: inventory.lot_id ? Number(inventory.lot_id) : undefined,
      quantity: (old?.quantity || 0) + a.allocatedQuantity,
    });
  }
  await api('shipping', 'post', 'outbound/ship', {
    warehouseId: hcm,
    orderNo: no,
    stagingLocationId: bins['STAGING-01'],
    carrierName: 'Vận chuyển Demo',
    trackingNumber: `${prefix}-TRACK-${suffix}`,
    items: [...shippingItems.values()],
  });
  return api('outbound', 'get', `outbound/orders/${view.id}`);
}

async function outbound(): Promise<void> {
  const shipped = await order(
    'DELIVERED',
    [
      { key: 'TOMATO', qty: 20 },
      { key: 'CARROT', qty: 12 },
    ],
    'SHIPPED',
  );
  await order('PACKED', [{ key: 'CARROT', qty: 1, unit: 'BOX' }], 'PACKED');
  await order('RESERVED', [{ key: 'POTATO', qty: 24 }], 'RESERVED');
  await order(
    'UOM-DRAFT',
    [
      { key: 'TOMATO', qty: 5, unit: 'BOX' },
      { key: 'CARROT', qty: 2, unit: 'BOX' },
    ],
    'DRAFT',
  );
  await order('SHORTAGE', [{ key: 'LETTUCE', qty: 1000 }], 'SHORTAGE');
  await order('CANCEL', [{ key: 'BAG', qty: 10 }], 'CANCELLED');
  await order('PICKING', [{ key: 'TOMATO', qty: 2, unit: 'BOX' }], 'PICKING');
  const returnNo = `${prefix}-RET-MIXED`;
  const exists = await db.stock_ledger.findFirst({
    where: { reference_id: returnNo },
  });
  if (!exists) {
    const tomato = shipped.items.find(
      (i: RecordView) => Number(i.skuId) === skus.TOMATO,
    );
    const carrot = shipped.items.find(
      (i: RecordView) => Number(i.skuId) === skus.CARROT,
    );
    const returned = await api('qc', 'post', 'outbound/returns', {
      warehouseId: hcm,
      returnNo,
      originalOrderNo: shipped.orderNo,
      returnReason: 'Demo kiểm tra bao bì và chất lượng',
      items: [
        {
          skuId: skus.TOMATO,
          orderLineId: String(tomato.lineId),
          lotId: Number(tomato.allocations[0].inventory.lotId),
          returnedQuantity: 2,
          disposition: 'RESTOCK',
          targetLocationId: bins.C01,
        },
        {
          skuId: skus.TOMATO,
          orderLineId: String(tomato.lineId),
          lotId: Number(tomato.allocations[0].inventory.lotId),
          returnedQuantity: 3,
          disposition: 'QC_PENDING',
          targetLocationId: bins['QC-01'],
        },
        {
          skuId: skus.TOMATO,
          orderLineId: String(tomato.lineId),
          lotId: Number(tomato.allocations[0].inventory.lotId),
          returnedQuantity: 1,
          disposition: 'DAMAGED',
          targetLocationId: bins['DAMAGED-01'],
        },
        {
          skuId: skus.CARROT,
          orderLineId: String(carrot.lineId),
          lotId: Number(carrot.allocations[0].inventory.lotId),
          returnedQuantity: 2,
          disposition: 'QC_PENDING',
          targetLocationId: bins['QC-01'],
        },
      ],
    });
    const entry = returned.items.find(
      (i: RecordView) => Number(i.skuId) === skus.CARROT,
    );
    await api('qc', 'post', `outbound/returns/${returnNo}/qc`, {
      warehouseId: hcm,
      operationNo: `${prefix}-QC-CARROT`,
      items: [
        {
          receiptEntryId: String(entry.receiptEntryId),
          quantity: 1,
          disposition: 'RESTOCK',
          targetLocationId: bins.C01,
        },
        {
          receiptEntryId: String(entry.receiptEntryId),
          quantity: 1,
          disposition: 'DAMAGED',
          targetLocationId: bins['DAMAGED-01'],
        },
      ],
    });
    const damagedEntry = await db.stock_ledger.findFirstOrThrow({
      where: {
        reference_id: returnNo,
        sku_id: BigInt(skus.CARROT),
        location_id: BigInt(bins['DAMAGED-01']),
        qty_change: { gt: 0 },
      },
      orderBy: { id: 'desc' },
    });
    await api('qc', 'post', `outbound/returns/${returnNo}/destroy`, {
      warehouseId: hcm,
      operationNo: `${prefix}-DESTROY-CARROT`,
      reason: 'Demo hàng không đạt sau kiểm định',
      items: [{ stockEntryId: String(damagedEntry.id), quantity: 1 }],
    });
  }
  const operationNo = `${prefix}-DISPOSE-NEAR`;
  if (
    !(await db.stock_ledger.findFirst({
      where: { reference_id: operationNo },
    }))
  ) {
    const inventory = await stock('NEAR-01', 'TOMATO', 'T-NEAR');
    await api(
      'manager',
      'post',
      `inventory/lots/${inventory.lot_id}/disposals`,
      {
        warehouseId: hcm,
        operationNo,
        reason: 'Demo hủy một phần lô cận hạn',
        items: [{ inventoryId: Number(inventory.id), quantity: 2 }],
      },
    );
  }
}

async function counts(): Promise<void> {
  for (const stage of ['DONE', 'PENDING', 'ACTIVE']) {
    const locationId = bins[`COUNT-${stage}-${runId}`];
    const existing = await db.cycle_count_sessions.findFirst({
      where: { location_id: BigInt(locationId), warehouse_id: BigInt(hcm) },
    });
    if (existing) continue;
    const count = await api('counter', 'post', 'cycle-counts', {
      warehouseId: String(hcm),
      locationId: String(locationId),
    });
    if (stage !== 'ACTIVE') {
      await api('counter', 'post', `cycle-counts/${count.id}/submit`, {
        warehouseId: String(hcm),
        items: count.items.map((i: RecordView) => ({
          itemId: String(i.id),
          countedQuantity:
            Number(i.systemQuantity) - (stage === 'DONE' ? 1 : 2),
        })),
      });
      if (stage === 'DONE')
        await api('manager', 'post', `cycle-counts/${count.id}/approve`);
    }
  }
  for (const stage of ['DONE', 'PENDING']) {
    const inventory = await stock(
      `ADJUST-${stage}-${runId}`,
      'POTATO',
      `P-ADJUST-${stage}`,
    );
    const reason = `${prefix} kiểm kê độc lập ${stage}`;
    if (
      await db.stock_adjustment_requests.findFirst({
        where: { inventory_id: inventory.id, reason },
      })
    )
      continue;
    const adjustment = await api('counter', 'post', 'stock-adjustments', {
      warehouseId: hcm,
      inventoryId: Number(inventory.id),
      countedQuantity: stage === 'DONE' ? 19 : 18,
      reason,
    });
    if (stage === 'DONE')
      await api(
        'manager',
        'post',
        `stock-adjustments/${adjustment.id}/approve`,
        { warehouseId: hcm },
      );
  }
}

async function verify(): Promise<RecordView> {
  for (const account of DEMO_ACCOUNTS) {
    const user = await db.users.findUniqueOrThrow({
      where: { id: users[account.key] },
      include: {
        user_roles: {
          include: {
            role: {
              include: { role_permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    assert(
      user.status === 'ACTIVE' && !user.is_deleted && !!user.password_hash,
      `${account.key} active credentials`,
    );
    assert(
      user.user_roles.length === 1,
      `${account.key} must have exactly one role assignment`,
    );
    const assignment = user.user_roles[0];
    const codes = assignment.role.role_permissions
      .filter((g) => g.permission.is_active)
      .map((g) => g.permission.code)
      .sort();
    assert(
      assignment.is_active &&
        assignment.role.is_active &&
        !assignment.expires_at &&
        assignment.role.code === account.role,
      `${account.key} role availability`,
    );
    assert(
      JSON.stringify(codes) ===
        JSON.stringify([...new Set(account.permissions)].sort()),
      `${account.key} exact permission matrix`,
    );
    assert(
      assignment.warehouse_id ===
        (account.scope === 'GLOBAL'
          ? null
          : BigInt(account.scope === 'HCM' ? hcm : dn)),
      `${account.key} warehouse scope`,
    );
    await api(
      account.key,
      'get',
      'inventory',
      {},
      account.scope === 'DN' ? dn : hcm,
      200,
    );
    if (account.scope !== 'GLOBAL') {
      await api(
        account.key,
        'get',
        'inventory',
        {},
        account.scope === 'DN' ? hcm : dn,
        403,
      );
      await api(account.key, 'get', 'users', {}, hcm, 403);
    }
  }
  await api('admin', 'get', 'users', {}, hcm, 200);
  // A forbidden request must fail at the guard before DTO validation or a write.
  for (const [key, path] of [
    ['auditor', 'outbound/orders'],
    ['picker', 'outbound/orders'],
    ['shipping', 'outbound/confirm-pick'],
    ['outbound', 'outbound/ship'],
    ['inbound', 'outbound/ship'],
    ['qc', 'inbound/receipts'],
    ['counter', 'outbound/reserve'],
    ['manager', 'master-data/skus'],
  ] as [Key, string][])
    await api(key, 'post', path, {}, hcm, 403);
  for (const [key, path] of [
    ['inbound', 'inbound/receipts'],
    ['inbound', 'inbound/putaway/tasks'],
    ['outbound', 'outbound/orders'],
    ['picker', 'outbound/pick-tasks'],
    ['shipping', 'outbound/orders'],
    ['qc', `outbound/returns/${prefix}-RET-MIXED`],
    ['counter', 'cycle-counts'],
    ['manager', 'stock-adjustments'],
    ['auditor', 'reports/stock-ledger'],
    ['branch', 'reports/stock-ledger'],
  ] as [Key, string][])
    await api(key, 'get', path, {}, key === 'branch' ? dn : hcm, 200);
  const pendingCount = await db.cycle_count_sessions.findFirstOrThrow({
    where: {
      warehouse_id: BigInt(hcm),
      location_id: BigInt(bins[`COUNT-PENDING-${runId}`]),
    },
  });
  if (pendingCount.status === 'PENDING_APPROVAL') {
    await api(
      'counter',
      'post',
      `cycle-counts/${pendingCount.id}/approve`,
      {},
      hcm,
      403,
    );
    await api(
      'auditor',
      'post',
      `cycle-counts/${pendingCount.id}/approve`,
      {},
      hcm,
      403,
    );
  }
  checks.push(
    '10 tài khoản: bộ quyền chính xác, quyền đọc, chặn quyền ghi và chặn truy cập kho khác',
  );
  const inventories = await db.inventory.findMany({
    where: { warehouse_id: { in: [BigInt(hcm), BigInt(dn)] } },
  });
  for (const inventory of inventories) {
    const movements = await db.stock_ledger.findMany({
      where: {
        warehouse_id: inventory.warehouse_id,
        location_id: inventory.location_id,
        sku_id: inventory.sku_id,
        lot_id: inventory.lot_id,
      },
      orderBy: { id: 'asc' },
    });
    let balance = new Prisma.Decimal(0);
    for (const entry of movements) {
      assert(
        entry.qty_before.equals(balance) &&
          entry.qty_after.equals(balance.plus(entry.qty_change)),
        `ledger chain ${entry.id}`,
      );
      balance = entry.qty_after;
    }
    assert(
      inventory.qty_on_hand.equals(balance),
      `inventory ${inventory.id} equals ledger sum`,
    );
    const reserved = await db.inventory_reservations.aggregate({
      where: { inventory_id: inventory.id, status: 'ACTIVE' },
      _sum: { quantity: true },
    });
    assert(
      inventory.qty_reserved.equals(reserved._sum.quantity || 0),
      `inventory ${inventory.id} reservation total`,
    );
  }
  checks.push(
    `${inventories.length} dòng tồn: đối chiếu toàn bộ chuỗi thẻ kho và số giữ hàng đang hoạt động`,
  );
  const draft = await db.outbound_orders.findUniqueOrThrow({
    where: { order_no: `${prefix}-SO-UOM-DRAFT` },
    include: { items: true },
  });
  const tomatoLine = draft.items.find((i) => Number(i.sku_id) === skus.TOMATO)!;
  assert(
    tomatoLine.requested_quantity.equals(5) &&
      tomatoLine.base_quantity.equals(60),
    '5 BOX = 60 KG',
  );
  checks.push('Quy đổi đơn xuất: 5 BOX = 60 KG');
  // Allocation is a mutation, so verify FEFO from the existing persisted allocations.
  const allocations = await db.outbound_allocations.findMany({
    where: { line: { order: { order_no: { startsWith: `${prefix}-SO-` } } } },
    include: {
      inventory: { include: { lot: true } },
      line: { include: { order: true } },
    },
  });
  for (const allocation of allocations)
    if (allocation.inventory.lot?.expiry_date) {
      const threshold = addCalendarDays(
        businessToday(allocation.line.order.delivery_date!),
        minimumShelfLifeDays(),
      );
      assert(
        allocation.inventory.lot.expiry_date >= threshold,
        `FEFO allocation ${allocation.id} delivery shelf-life`,
      );
    }
  checks.push(
    `${allocations.length} phân bổ: HSD đạt ngày giao + ${minimumShelfLifeDays()} ngày`,
  );
  const scenarioCounts = await db.cycle_count_sessions.findMany({
    where: {
      warehouse_id: BigInt(hcm),
      location_id: {
        in: ['DONE', 'PENDING', 'ACTIVE'].map((s) =>
          BigInt(bins[`COUNT-${s}-${runId}`]),
        ),
      },
    },
    include: { adjustment: true },
  });
  for (const count of scenarioCounts)
    if (count.adjustment?.status === 'APPROVED')
      assert(
        count.adjustment.created_by !== count.adjustment.updated_by,
        'independent count reviewer',
      );
  checks.push(
    'Kiểm kê và duyệt chênh lệch dùng hai người khác nhau; ô kiểm kê riêng không khóa luồng xuất',
  );
  const stocks = inventories.map((i) => ({
    id: String(i.id),
    warehouseId: String(i.warehouse_id),
    skuId: String(i.sku_id),
    locationId: String(i.location_id),
    lotId: i.lot_id?.toString() || null,
    onHand: i.qty_on_hand.toString(),
    reserved: i.qty_reserved.toString(),
    isBlocked: i.is_blocked,
  }));
  const scope = { inventory: { warehouse_id: BigInt(hcm) } };
  return {
    runId,
    generatedAt: new Date().toISOString(),
    warehouses: { hcm, dn },
    checks,
    accounts: DEMO_ACCOUNTS.map((a) => ({
      ...a,
      id: users[a.key]?.toString(),
      email: `demo.${a.key}@mini-wms.test`,
    })),
    receipts: await db.receipts.findMany({
      where: { receipt_no: { startsWith: `${prefix}-` } },
      select: { id: true, receipt_no: true, status: true },
    }),
    movements: await db.movement_tasks.findMany({
      where: { task_no: { startsWith: `${prefix}-` } },
      select: { id: true, task_no: true, status: true },
    }),
    orders: await db.outbound_orders.findMany({
      where: { order_no: { startsWith: `${prefix}-` } },
      select: { id: true, order_no: true, status: true },
    }),
    cycleCounts: scenarioCounts.map((c) => ({
      id: String(c.id),
      locationId: String(c.location_id),
      status: c.status,
    })),
    adjustments: await db.stock_adjustment_requests.findMany({
      where: { ...scope, reason: { startsWith: prefix } },
      select: { id: true, reason: true, status: true },
    }),
    lots: await db.lots.count({ where: { lot_no: { startsWith: prefix } } }),
    ledgerEntries: await db.stock_ledger.count({
      where: { warehouse_id: { in: [BigInt(hcm), BigInt(dn)] } },
    }),
    stocks,
  };
}

async function handover(
  report: RecordView,
  credentials?: DemoCredential[],
): Promise<void> {
  const json = JSON.stringify(
    report,
    (_, value) => (typeof value === 'bigint' ? value.toString() : value),
    2,
  );
  await mkdir(output, { recursive: true, mode: 0o700 });
  await writeFile(resolve(output, `${prefix}-manifest.json`), json);
  const rows = (key: string, field: string) =>
    report[key]
      .map((r: RecordView) => `| ${r.id} | ${r[field]} | ${r.status} |`)
      .join('\n');
  const doc =
    `# Demo MINI-WMS – ${runId}\n\nĐã seed vào database đang cấu hình. Chọn **Kho Demo TP.HCM (DEMO-HCM)** ở header; kho Đà Nẵng dùng để chứng minh cách ly quyền. Dữ liệu WH01 và tài khoản cũ được giữ nguyên.\n\n` +
    `## Tài khoản\n\nMật khẩu nằm trong file credentials.json cùng thư mục, chỉ lưu cục bộ (quyền file 0600).\n\n| Email | Vai trò | Phạm vi |\n|---|---|---|\n` +
    report.accounts
      .map(
        (a: RecordView) =>
          `| ${a.email} | ${a.name} (${a.role}) | ${a.scope} |`,
      )
      .join('\n') +
    `\n\nAdmin quản trị toàn hệ thống. Manager duyệt kiểm kê/điều chỉnh, hủy lô và giám sát vận hành; không quản trị người dùng/danh mục. Inbound nhập+cất; Outbound tạo/phân bổ/giữ/giải phóng đơn; Picker soạn/cân/đóng gói; Shipping chỉ bàn giao; QC tiếp nhận/kiểm định/xử lý hàng trả; Counter kiểm kê/tạo yêu cầu điều chỉnh/chuyển nội bộ, không duyệt; Auditor và Branch chỉ đọc. Các endpoint PUTAWAY và INBOUND hiện gộp quyền xem vào quyền thao tác nên Auditor không được cấp chúng để giữ đúng chế độ chỉ đọc.\n\n` +
    `## Luồng demo đề nghị\n\n1. **Inbound:** mở GRN-DRAFT, kiểm tra dòng CARROT 4 BOX; xác nhận nhận hàng rồi cất từ RECV-01 vào STORAGE. Các phiếu PA-WAIT/PA-WORK sẵn để demo xác nhận chuyển tồn.\n` +
    `2. **Outbound:** SO-UOM-DRAFT có TOMATO 5 BOX = 60 KG, CARROT 2 BOX = 24 KG; hẹn giao ${delivery}. Phân bổ FEFO loại lô hết hạn và lô T-NEAR (HSD ${date(1)}), chỉ lấy HSD từ ${date(1 + minimumShelfLifeDays())}.\n` +
    `3. **Picker:** tiếp tục SO-PICKING (đã soạn 12/24 KG), hoặc tạo task cho SO-RESERVED. Đóng gói sau khi soạn đủ; TOMATO yêu cầu cân thực tế.\n` +
    `4. **Shipping:** SO-PACKED sẵn bàn giao vận chuyển. SO-DELIVERED có lịch sử nhận→cất→giữ→soạn→cân→kiện→xuất thật, dùng demo tiếp nhận hàng trả.\n` +
    `5. **QC:** ${prefix}-RET-MIXED có 2 KG tomato bán lại, 3 KG tomato chờ QC, 1 KG tomato hàng lỗi, 2 KG carrot đã QC (1 bán lại, 1 đã hủy). QC-01/DAMAGED-01 không pick được. Mỗi lần tiếp nhận kiểm tra lượng trả cộng dồn theo dòng/lô.\n` +
    `6. **Counter → Manager:** COUNT-ACTIVE để nhập thực đếm; COUNT-PENDING đã nhập 8/10 chờ duyệt; COUNT-DONE đã duyệt 9/10. Hai người riêng; kiểm kê chỉ khóa các BIN chuyên dụng. ADJUST-PENDING có 18/20 chờ duyệt; ADJUST-DONE đã duyệt 19/20.\n` +
    `7. **Transfer:** TR-WAIT/TR-WORK để demo chuyển nội bộ; TR-DONE có thẻ kho OUT/IN đối ứng.\n` +
    `8. **Inventory/Reports:** xem tồn, giữ hàng, thẻ kho, lịch sử hủy cận hạn (2/10 KG), trạng thái EXPIRED và cảnh báo; SO-SHORTAGE yêu cầu 1000 KG lettuce để demo thiếu hàng.\n` +
    `9. **RBAC:** Auditor thử tạo đơn bị 403; Counter thử duyệt bị 403; Branch chỉ thấy DEMO-DN (50 KG carrot), truy cập DEMO-HCM bị 403. Không cấp ADMIN toàn hệ thống cho người vận hành.\n\n` +
    `## Chứng từ hiện tại\n\n### Phiếu nhập\n| ID | Mã | Trạng thái |\n|---|---|---|\n${rows('receipts', 'receipt_no')}\n\n### Cất/chuyển\n| ID | Mã | Trạng thái |\n|---|---|---|\n${rows('movements', 'task_no')}\n\n### Đơn xuất\n| ID | Mã | Trạng thái |\n|---|---|---|\n${rows('orders', 'order_no')}\n\n` +
    `## Kiểm chứng\n\n${checks.map((c) => `- ${c}`).join('\n')}\n\nNgày HSD theo ngày chạy seed. Sau vài ngày, lô demo sẽ cận hạn/hết hạn đúng nghiệp vụ; chạy seed với ngày mới tạo bộ chứng từ/lô mới, không tự sửa HSD chứng từ cũ. Cùng DEMO_RUN_ID chạy lại giữ nguyên dữ liệu đã tương tác, không cộng tồn lần nữa. Các workflow được gọi qua controller/guard/validation/service/ledger thật; không insert trạng thái hoàn tất giả hoặc sửa trực tiếp qty_on_hand.\n`;
  await writeFile(resolve(output, `${prefix}-HUONG-DAN.md`), doc);
  if (credentials)
    await writeFile(
      resolve(output, 'TAI-KHOAN-DEMO.md'),
      '# Tài khoản demo cục bộ\n\n| Email | Mật khẩu | Vai trò |\n|---|---|---|\n' +
        credentials
          .map((c) => `| ${c.email} | ${c.password} | ${c.name} |`)
          .join('\n') +
        '\n',
      { mode: 0o600 },
    );
  console.log(
    JSON.stringify(
      {
        runId,
        warehouses: report.warehouses,
        accounts: report.accounts.length,
        receipts: report.receipts.length,
        movements: report.movements.length,
        orders: report.orders.length,
        lots: report.lots,
        inventoryRows: report.stocks.length,
        ledgerEntries: report.ledgerEntries,
        checks: report.checks,
        output,
      },
      null,
      2,
    ),
  );
}

async function main(): Promise<void> {
  const target = new URL(process.env.DATABASE_URL || 'http://missing');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname))
    throw new Error('Demo seed only supports a local development database');
  process.env.LOT_EXPIRY_AUTO_ENABLED = 'false'; // Do not run a global expiry sweep while seeding/checking.
  Object.defineProperty(BigInt.prototype, 'toJSON', {
    configurable: true,
    value: function (this: bigint) {
      return this.toString();
    },
  });
  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  db = app.get(PrismaService);
  app.useGlobalGuards(new ProtectGuard(app.get(Reflector), db));
  await app.init();
  if (process.argv.includes('--check')) {
    await load();
    await handover(await verify());
    return;
  }
  await db.$transaction(
    async (lock) => {
      const result = await lock.$queryRaw<
        { locked: boolean }[]
      >`SELECT pg_try_advisory_xact_lock(946271, 20261009) AS locked`;
      assert(result[0].locked, 'another demo seed is running');
      const credentials = await catalog();
      await load();
      for (const credential of credentials) {
        const response = await request(app.getHttpServer())
          .post('/api/auth/login')
          .send({ email: credential.email, password: credential.password });
        assert(
          response.status === 201 && response.body.data.accessToken,
          `login ${credential.email}`,
        );
      }
      checks.push('Đăng nhập thực tế thành công cả 10 tài khoản');
      await opening();
      await inbound();
      await outbound();
      await counts();
      await handover(await verify(), credentials);
    },
    { timeout: 300000, maxWait: 10000 },
  );
}
main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Demo seed failed');
    process.exitCode = 1;
  })
  .finally(async () => {
    await app?.close();
  });
