import { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import * as QRCode from 'qrcode';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PERMISSION_DEFINITIONS } from '../src/common/constant/permission.constant';
import { ProtectGuard } from '../src/common/protect/protect.guard';
import { InventoryLedgerService } from '../src/modules/modules-api/inventory/inventory-ledger.service';
import { LotExpiryService } from '../src/modules/modules-api/inventory/lot-expiry.service';
import {
  addCalendarDays,
  businessToday,
} from '../src/modules/modules-api/operations/expiry-date';
import { PrismaService } from '../src/modules/modules-system/prisma/prisma.service';
import { RequestContextService } from '../src/modules/modules-system/request-context/request-context.service';
import { TokenService } from '../src/modules/modules-system/token/token.service';
import { benchmarkOperations } from './operations-benchmark';

// This suite uses real authentication, Nest validation/controllers/services,
// PostgreSQL transactions and every production migration/constraint.
describe('Warehouse operating workflows (HTTP + PostgreSQL)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let context: RequestContextService;
  let fixture: {
    warehouse: number;
    otherWarehouse: number;
    source: number;
    target: number;
    recv: number;
    staging: number;
    sku: number;
    substitute: number;
    noLot: number;
    uom: number;
    lot: number;
    inventory: number;
    actor: bigint;
    token: string;
  };
  beforeAll(async () => {
    const url = new URL(process.env.TEST_DATABASE_URL || 'http://invalid');
    if (
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      !url.pathname.endsWith('_test') ||
      process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL
    )
      throw new Error('A dedicated local TEST_DATABASE_URL is required');
    Object.defineProperty(BigInt.prototype, 'toJSON', {
      configurable: true,
      value: function (this: bigint) {
        return Number.isSafeInteger(Number(this))
          ? Number(this)
          : this.toString();
      },
    });
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    db = app.get(PrismaService);
    context = app.get(RequestContextService);
    app.useGlobalGuards(new ProtectGuard(app.get(Reflector), db));
    // Keep one listening server for the suite; per-request auto-close races concurrent dispatches.
    await app.listen(0, '127.0.0.1');
  });
  afterAll(async () => {
    await app?.close();
  });

  it('reads outbound availability through permission, validation and DB without changing stock', async () => {
    const where = {
      warehouse_id: BigInt(fixture.warehouse),
      sku_id: BigInt(fixture.sku),
    };
    const before = await db.inventory.findMany({
      where,
      orderBy: { id: 'asc' },
    });
    const ledgerBefore = await db.stock_ledger.count({ where });
    const result = await request(app.getHttpServer())
      .get('/api/outbound/availability')
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .query({
        warehouseId: String(fixture.warehouse),
        skuId: String(fixture.sku),
        deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
        minimumShelfLifeDays: 0,
      })
      .expect(200);
    expect(result.body.data.availableBase).toMatch(/^\d+\.\d{4}$/);
    expect(result.body.data.baseUom).toBeTruthy();
    const after = await db.inventory.findMany({
      where,
      orderBy: { id: 'asc' },
    });
    expect(after).toEqual(before);
    expect(await db.stock_ledger.count({ where })).toBe(ledgerBefore);
  });

  it('filters inventory before paging and summarizes distinct lots without leaking another warehouse', async () => {
    const headers = {
      Authorization: `Bearer ${fixture.token}`,
      'X-Warehouse-Id': String(fixture.warehouse),
    };
    const listed = await request(app.getHttpServer())
      .get('/api/inventory')
      .set(headers)
      .query({ page: 2, pageSize: 1, skuId: fixture.sku })
      .expect(200);
    expect(listed.body.data.items).toHaveLength(1);
    expect(listed.body.data.pagination).toMatchObject({
      total: 4,
      totalPages: 4,
      page: 2,
    });
    expect(typeof listed.body.data.items[0].id).toBe('string');
    expect(typeof listed.body.data.items[0].qtyOnHand).toBe('string');
    expect(listed.body.data.items[0].sku.name).toBe('FRESH');
    const summary = await request(app.getHttpServer())
      .get('/api/inventory/summary')
      .set(headers)
      .query({ skuId: fixture.sku, page: 2, pageSize: 1 })
      .expect(200);
    expect(summary.body.data).toMatchObject({
      totalBalances: 4,
      totalSkus: 1,
      totalLots: 3,
      validLots: 2,
      expiredLots: 1,
    });
    const expired = await request(app.getHttpServer())
      .get('/api/inventory')
      .set(headers)
      .query({ expiry: 'expired', pageSize: 1 })
      .expect(200);
    expect(expired.body.data.pagination.total).toBe(1);
    expect(expired.body.data.items[0].lot.expiryDate.slice(0, 10)).toBe(
      '2000-01-01',
    );
    const aggregate = await request(app.getHttpServer())
      .get('/api/inventory/summary')
      .set('Authorization', `Bearer ${fixture.token}`)
      .query({ skuId: fixture.sku })
      .expect(200);
    expect(aggregate.body.data.totalBalances).toBe(4);
    const searched = await request(app.getHttpServer())
      .get('/api/inventory')
      .set(headers)
      .query({ search: 'FRESH', pageSize: 1 })
      .expect(200);
    expect(searched.body.data.pagination.total).toBe(4);
    await request(app.getHttpServer())
      .get('/api/inventory/summary')
      .set('Authorization', `Bearer ${fixture.token}`)
      .query({ warehouseId: fixture.otherWarehouse })
      .expect(403);
  });

  it('scopes BIN lookup and requires location permission without removing SKU barcode lookup', async () => {
    const headers = {
      Authorization: `Bearer ${fixture.token}`,
      'X-Warehouse-Id': String(fixture.warehouse),
    };
    const scan = await request(app.getHttpServer())
      .get('/api/master-data/lookup/barcode/SRC')
      .set(headers)
      .expect(200);
    expect(scan.body.data.locationInfo.id).toBe(fixture.source);
    await request(app.getHttpServer())
      .get('/api/master-data/lookup/barcode/SRC')
      .set('Authorization', `Bearer ${fixture.token}`)
      .query({ warehouseId: fixture.otherWarehouse })
      .expect(403);
    const role = await db.user_roles.findFirstOrThrow({
      where: { user_id: fixture.actor },
    });
    await db.withActor(fixture.actor, (tx) =>
      tx.role_permissions.deleteMany({
        where: {
          role_id: role.role_id,
          permission: { code: 'LOCATION.READ' },
        },
      }),
    );
    await request(app.getHttpServer())
      .get('/api/master-data/lookup/barcode/SRC')
      .set(headers)
      .expect(403);
    const sku = await db.skus.findUniqueOrThrow({
      where: { id: BigInt(fixture.sku) },
    });
    await request(app.getHttpServer())
      .get(`/api/master-data/lookup/barcode/${sku.sku_code}`)
      .set(headers)
      .expect(200);
    const list = await request(app.getHttpServer())
      .get('/api/inventory')
      .set(headers)
      .expect(200);
    expect(list.body.data.items[0].location).toBeUndefined();
    const detail = await request(app.getHttpServer())
      .get(`/api/inventory/${fixture.inventory}`)
      .set(headers)
      .expect(200);
    expect(detail.body.data.location).toBeUndefined();
  });

  beforeEach(async () => {
    const prefix = randomUUID().slice(0, 8).toUpperCase();
    const system = await db.users.findFirstOrThrow({
      where: { username: { equals: 'SYSTEM', mode: 'insensitive' } },
    });
    const actor = await db.withActor(system.id, (tx) =>
      tx.users.create({
        data: {
          username: `TEST${prefix}`,
          email: `${prefix}@example.invalid`,
          status: 'ACTIVE',
          created_by: system.id,
          updated_by: system.id,
        },
      }),
    );
    const data = await db.withActor(actor.id, async (tx) => {
      const audit = { created_by: actor.id, updated_by: actor.id };
      const warehouse = await tx.warehouses.create({
        data: { ...audit, code: `W${prefix}`, name: 'Integration warehouse' },
      });
      const otherWarehouse = await tx.warehouses.create({
        data: { ...audit, code: `X${prefix}`, name: 'Other warehouse' },
      });
      const role = await tx.roles.create({
        data: { ...audit, code: `R${prefix}`, name: 'Test operator' },
      });
      for (const definition of PERMISSION_DEFINITIONS) {
        const permission = await tx.permissions.upsert({
          where: { code: definition.code },
          update: {},
          create: { ...audit, ...definition },
        });
        await tx.role_permissions.create({
          data: { ...audit, role_id: role.id, permission_id: permission.id },
        });
      }
      await tx.user_roles.create({
        data: {
          ...audit,
          user_id: actor.id,
          role_id: role.id,
          warehouse_id: warehouse.id,
        },
      });
      const zone = await tx.locations.create({
        data: {
          ...audit,
          warehouse_id: warehouse.id,
          location_type: 'ZONE',
          code: 'Z',
        },
      });
      const aisle = await tx.locations.create({
        data: {
          ...audit,
          warehouse_id: warehouse.id,
          location_type: 'AISLE',
          parent_id: zone.id,
          code: 'A',
        },
      });
      const rack = await tx.locations.create({
        data: {
          ...audit,
          warehouse_id: warehouse.id,
          location_type: 'RACK',
          parent_id: aisle.id,
          code: 'R',
        },
      });
      const bins = [];
      for (const [code, purpose] of [
        ['SRC', 'STORAGE'],
        ['TARGET', 'STORAGE'],
        ['RECV', 'RECV'],
        ['STAGING', 'STAGING'],
      ])
        bins.push(
          await tx.locations.create({
            data: {
              ...audit,
              warehouse_id: warehouse.id,
              location_type: 'BIN',
              parent_id: rack.id,
              code,
              purpose,
            },
          }),
        );
      const uom = await tx.uoms.create({
        data: {
          ...audit,
          code: `U${prefix}`,
          name: 'Kilogram test',
          uom_type: 'WEIGHT',
        },
      });
      const skus = [];
      for (const [code, tracked] of [
        ['FRESH', true],
        ['SUB', false],
        ['NOLOT', false],
      ] as const) {
        const sku = await tx.skus.create({
          data: {
            ...audit,
            sku_code: `${prefix}-${code}`,
            name: code,
            status: 'ACTIVE',
            is_lot_tracked: tracked,
            is_expiry_tracked: tracked,
            is_catch_weight: true,
            weight_per_base_unit: 1,
          },
        });
        await tx.sku_uoms.create({
          data: {
            ...audit,
            sku_id: sku.id,
            uom_id: uom.id,
            is_base: true,
            factor_to_base: 1,
          },
        });
        skus.push(sku);
      }
      const lot = await tx.lots.create({
        data: {
          ...audit,
          sku_id: skus[0].id,
          lot_no: `L${prefix}`,
          expiry_date: new Date('2099-01-01'),
        },
      });
      const expired = await tx.lots.create({
        data: {
          ...audit,
          sku_id: skus[0].id,
          lot_no: `E${prefix}`,
          expiry_date: new Date('2000-01-01'),
        },
      });
      const inactive = await tx.lots.create({
        data: {
          ...audit,
          sku_id: skus[0].id,
          lot_no: `I${prefix}`,
          expiry_date: new Date('2099-01-01'),
          status: 'INACTIVE',
        },
      });
      const movement = await tx.movement_types.upsert({
        where: { code: 'TEST_OPEN' },
        update: {},
        create: {
          ...audit,
          code: 'TEST_OPEN',
          name: 'Test opening',
          direction: 'IN',
        },
      });
      const ref = await tx.reference_types.upsert({
        where: { code: 'TEST' },
        update: {},
        create: { ...audit, code: 'TEST', name: 'Test' },
      });
      return {
        warehouse,
        otherWarehouse,
        bins,
        uom,
        skus,
        lot,
        expired,
        inactive,
        movement,
        ref,
      };
    });
    const ledger = app.get(InventoryLedgerService);
    await context.run(
      {
        actorId: actor.id,
        warehouseScope: { kind: 'global', warehouseIds: [] },
      },
      async () => {
        for (const [sku, lot, quantity, location] of [
          [data.skus[0].id, data.lot.id, 25, data.bins[0].id],
          [data.skus[0].id, data.expired.id, 5, data.bins[0].id],
          [data.skus[0].id, data.inactive.id, 5, data.bins[0].id],
          [data.skus[0].id, data.lot.id, 10, data.bins[2].id],
          [data.skus[1].id, null, 40, data.bins[0].id],
          [data.skus[2].id, null, 15, data.bins[0].id],
        ] as const) {
          await ledger.recordMovement(
            {
              entryKey: randomUUID(),
              warehouseId: data.warehouse.id,
              locationId: location,
              skuId: sku,
              lotId: lot,
              movementTypeId: data.movement.id,
              referenceTypeId: data.ref.id,
              referenceId: prefix,
              referenceLineId: randomUUID(),
              qtyChange: String(quantity),
            },
            { actorId: actor.id },
          );
        }
      },
    );
    const inventory = await db.inventory.findFirstOrThrow({
      where: {
        location_id: data.bins[0].id,
        sku_id: data.skus[0].id,
        lot_id: data.lot.id,
      },
    });
    fixture = {
      warehouse: Number(data.warehouse.id),
      otherWarehouse: Number(data.otherWarehouse.id),
      source: Number(data.bins[0].id),
      target: Number(data.bins[1].id),
      recv: Number(data.bins[2].id),
      staging: Number(data.bins[3].id),
      sku: Number(data.skus[0].id),
      substitute: Number(data.skus[1].id),
      noLot: Number(data.skus[2].id),
      lot: Number(data.lot.id),
      uom: Number(data.uom.id),
      inventory: Number(inventory.id),
      actor: actor.id,
      token: app.get(TokenService).createTokens(actor.id.toString())
        .accessToken,
    };
  });

  it('prints SKU–UOM labels from active stored barcodes and never invents missing codes', async () => {
    const path = `master-data/skus/${fixture.sku}/uoms/${fixture.uom}/label`;
    const missing = (await get(path).expect(200)).body.data;
    expect(missing.barcode).toBeNull();
    expect(missing.qrDataUrl).toBeNull();
    const mapping = await db.sku_uoms.findFirstOrThrow({
      where: { sku_id: BigInt(fixture.sku), uom_id: BigInt(fixture.uom) },
    });
    const barcode = `LABEL-${randomUUID()}`;
    await db.withActor(fixture.actor, (tx) =>
      tx.sku_barcodes.create({
        data: {
          sku_uom_id: mapping.id,
          barcode,
          barcode_type: 'QR',
          is_primary: true,
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
    );
    const label = (await get(path).expect(200)).body.data;
    expect(label.skuId).toBe(String(fixture.sku));
    expect(label.uomId).toBe(String(fixture.uom));
    expect(label.factorToBase).toBe('1');
    expect(label.barcode).toBe(barcode);
    expect(label.qrDataUrl).toBe(
      await QRCode.toDataURL(barcode, {
        width: 300,
        margin: 4,
        errorCorrectionLevel: 'M',
      }),
    );
    expect(
      (await get(`master-data/lookup/barcode/${barcode}`).expect(200)).body.data
        .sku.id,
    ).toBe(fixture.sku);
    await get(
      `master-data/skus/9223372036854775808/uoms/${fixture.uom}/label`,
    ).expect(400);
  });

  it('preserves an inventory ID beyond the JS safe range and rejects lossy reservation inputs', async () => {
    const id =
      9007199254740993n +
      BigInt(Date.now()) +
      BigInt(Math.floor(Math.random() * 1000000));
    await db.withActor(fixture.actor, async (tx) => {
      const lot = await tx.lots.create({
        data: {
          sku_id: BigInt(fixture.sku),
          lot_no: `EXACT-${randomUUID()}`,
          expiry_date: new Date('2099-01-01'),
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      });
      await tx.inventory.create({
        data: {
          id,
          warehouse_id: BigInt(fixture.warehouse),
          location_id: BigInt(fixture.source),
          sku_id: BigInt(fixture.sku),
          lot_id: lot.id,
          qty_on_hand: 0,
          qty_reserved: 0,
          qty_available: 0,
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      });
    });
    const detail = (await get(`inventory/${id}`).expect(200)).body.data;
    expect(detail.id).toBe(String(id));
    expect(detail.qtyOnHand).toBe('0');
    await get('inventory', { page: 21474837 }).expect(400);
    await get('inbound/receipts/list', { page: 21474837 }).expect(400);
    await get('outbound/orders', { page: 21474837 }).expect(400);
    const base = {
      inventoryId: fixture.inventory,
      referenceTypeId: fixture.uom,
      referenceId: 'EXACT',
      quantity: '0.1',
    };
    await post('inventory/reserve', {
      ...base,
      inventoryId: 9007199254740992,
    }).expect(403);
    await post('inventory/reserve', { ...base, quantity: '0.00001' }).expect(
      400,
    );
    await get('inventory/9223372036854775808').expect(403);
    const preview = (
      await post('master-data/uoms/convert-exact', {
        skuId: String(fixture.sku),
        fromUomId: String(fixture.uom),
        quantity: '99999999999999.9999',
      }).expect(201)
    ).body.data;
    expect(preview.convertedQuantity).toBe('99999999999999.9999');
  });

  (process.env.WMS_BENCHMARK === '1' ? it : it.skip)(
    'measures coordinator latency and lock contention while reconciling the ledger',
    async () => {
      await benchmarkOperations(app, db, context, fixture);
    },
    120000,
  );

  it('pages and searches 10000 inventory balances without a catalog fetch or a hidden row cap', async () => {
    for (let offset = 0; offset < 10000; offset += 500)
      await db.withActor(fixture.actor, async (tx) => {
        const audit = { created_by: fixture.actor, updated_by: fixture.actor };
        const names = Array.from(
          { length: 500 },
          (_, i) => `BULK-${String(offset + i).padStart(5, '0')}`,
        );
        await tx.lots.createMany({
          data: names.map((lot_no) => ({
            ...audit,
            sku_id: BigInt(fixture.sku),
            lot_no,
            expiry_date: new Date('2099-01-01'),
          })),
        });
        const lots = await tx.lots.findMany({
          where: { sku_id: BigInt(fixture.sku), lot_no: { in: names } },
          select: { id: true },
        });
        await tx.inventory.createMany({
          data: lots.map((lot) => ({
            ...audit,
            warehouse_id: BigInt(fixture.warehouse),
            location_id: BigInt(fixture.source),
            sku_id: BigInt(fixture.sku),
            lot_id: lot.id,
            qty_on_hand: 0,
            qty_reserved: 0,
            qty_available: 0,
          })),
        });
      });
    const last = (
      await get('inventory', {
        search: 'BULK-',
        page: 500,
        pageSize: 20,
      }).expect(200)
    ).body.data;
    expect(last.items).toHaveLength(20);
    expect(last.pagination).toMatchObject({ total: 10000, totalPages: 500 });
    const exact = (await get('inventory', { search: 'BULK-09999' }).expect(200))
      .body.data;
    expect(exact.pagination.total).toBe(1);
    expect(exact.items[0].lot.lotNo).toBe('BULK-09999');
    const summary = (
      await get('inventory/summary', { search: 'BULK-' }).expect(200)
    ).body.data;
    expect(summary).toMatchObject({
      totalBalances: 10000,
      totalLots: 10000,
      totalSkus: 1,
    });
    const exported = (
      await get('inventory/export', {
        search: 'BULK-',
        page: 500,
        pageSize: 20,
      }).expect(200)
    ).body.data;
    expect(exported.total).toBe(10000);
    expect(exported.content.trim().split('\r\n')).toHaveLength(10001);
    expect(exported.content).toContain('BULK-09999');
  }, 60000);

  const post = (path: string, body: object) =>
    request(app.getHttpServer())
      .post(`/api/${path}`)
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .query({ warehouseId: fixture.warehouse })
      .send(body);
  const get = (path: string, query: object = {}) =>
    request(app.getHttpServer())
      .get(`/api/${path}`)
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .query(query);
  const create = async (quantity = 10, skuId = fixture.sku) =>
    (
      await post('outbound/orders', {
        warehouseId: fixture.warehouse,
        customerName: 'Customer',
        deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
        shippingAddress: 'Address',
        items: [{ skuId, quantity }],
      }).expect(201)
    ).body.data;
  const allocate = async (orderNo: string) =>
    (
      await post('outbound/allocate', {
        warehouseId: fixture.warehouse,
        orderNo,
      }).expect(200)
    ).body.data;
  const reserve = async (orderNo: string, plan: any) => {
    const allocations = plan.items.flatMap((line: any) =>
      line.allocations.map((a: any) => ({
        inventoryId: a.inventoryId,
        quantity: a.allocatedQuantity,
      })),
    );
    return (
      await post('outbound/reserve', {
        warehouseId: fixture.warehouse,
        orderNo,
        allocations,
      }).expect(201)
    ).body.data;
  };
  const ready = async (quantity = 10) => {
    const order = await create(quantity);
    const plan = await allocate(order.orderNo);
    await reserve(order.orderNo, plan);
    await approvePicking(order.id);
    const task = (
      await post('outbound/pick-tasks', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        assignedTo: Number(fixture.actor),
      }).expect(201)
    ).body.data;
    return { order, plan, task, allocation: plan.items[0].allocations[0] };
  };
  const pick = (
    orderNo: string,
    allocation: any,
    quantity: number,
    requestKey = randomUUID(),
  ) =>
    post('outbound/confirm-pick', {
      warehouseId: fixture.warehouse,
      orderNo,
      stagingLocationId: fixture.staging,
      requestKey,
      picks: [
        {
          allocationId: allocation.allocationId,
          inventoryId: allocation.inventoryId,
          pickedQuantity: quantity,
        },
      ],
    });

  const weigh = async (order: any, actual: number, theoretical = actual) =>
    (
      await post('outbound/catch-weight', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        lineId: order.items[0].lineId,
        skuId: fixture.sku,
        uomId: fixture.uom,
        theoreticalQuantity: theoretical,
        actualWeight: actual,
      }).expect(200)
    ).body.data;
  const reviewer = async () => {
    const role = await db.user_roles.findFirstOrThrow({
      where: { user_id: fixture.actor, role: { code: { startsWith: 'R' } } },
    });
    const user = await db.withActor(fixture.actor, async (tx) => {
      const audit = { created_by: fixture.actor, updated_by: fixture.actor };
      const u = await tx.users.create({
        data: {
          ...audit,
          username: `REVIEW${randomUUID().slice(0, 8)}`,
          email: `${randomUUID()}@example.invalid`,
          status: 'ACTIVE',
        },
      });
      await tx.user_roles.create({
        data: {
          ...audit,
          user_id: u.id,
          role_id: role.role_id,
          warehouse_id: BigInt(fixture.warehouse),
        },
      });
      return u;
    });
    return app.get(TokenService).createTokens(user.id.toString()).accessToken;
  };
  const authorizeSubstitution = async () => {
    await db.withActor(fixture.actor, async (tx) => {
      const audit = { created_by: fixture.actor, updated_by: fixture.actor };
      const role = await tx.roles.upsert({
        where: { code: 'WH_MANAGER' },
        update: {},
        create: { ...audit, code: 'WH_MANAGER', name: 'Warehouse manager' },
      });
      await tx.user_roles.create({
        data: {
          ...audit,
          user_id: fixture.actor,
          role_id: role.id,
          warehouse_id: BigInt(fixture.warehouse),
        },
      });
    });
  };
  const substitutionEvidence = () => ({
    equivalentFactor: '1',
    customerConfirmation: 'KH xác nhận theo mã TEST',
    substitutionReason: 'SKU gốc thiếu tồn',
    customerConfirmedAt: new Date(Date.now() - 1000).toISOString(),
  });
  const reviewAdjustment = (id: string, token: string, action = 'approve') =>
    request(app.getHttpServer())
      .post(`/api/stock-adjustments/${id}/${action}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .send({ warehouseId: fixture.warehouse });

  it('exports every filtered inventory and ledger row with exact quantities, UOM and warehouse scope', async () => {
    const exported = (
      await get('inventory/export', {
        skuId: fixture.sku,
        page: 2,
        pageSize: 1,
      }).expect(200)
    ).body.data;
    const detail = (await get(`inventory/${fixture.inventory}`).expect(200))
      .body.data;
    expect(detail.sku.skuUoms[0].uom.code).toBe(
      (await db.uoms.findUniqueOrThrow({ where: { id: BigInt(fixture.uom) } }))
        .code,
    );
    expect(exported.total).toBe(4);
    expect(exported.content.startsWith('\uFEFF')).toBe(true);
    expect(exported.content.trim().split('\r\n')).toHaveLength(5);
    expect(exported.content).toContain('"25"');
    const ledger = (
      await get('reports/stock-ledger-history/export', {
        skuId: fixture.sku,
        page: 2,
        limit: 1,
      }).expect(200)
    ).body.data;
    expect(ledger.total).toBe(4);
    expect(ledger.content.trim().split('\r\n')).toHaveLength(5);
    expect(ledger.content).toContain('"TEST_OPEN"');
    await get('inventory/export', {
      warehouseId: fixture.otherWarehouse,
    }).expect(403);
    await get('reports/stock-ledger-history/export', {
      warehouseId: fixture.otherWarehouse,
    }).expect(403);
  });

  it('aggregates all BIN balances and withholds reference text without location-read permission', async () => {
    const summary = (await get('inventory/location-summary').expect(200)).body
      .data.items;
    expect(
      summary.find((row: any) => row.locationId === String(fixture.source)),
    ).toMatchObject({ balances: 5, blockedBalances: 0 });
    await post('cycle-counts', {
      warehouseId: String(fixture.warehouse),
      locationId: String(fixture.target),
    }).expect(201);
    const frozen = (await get('inventory/location-summary').expect(200)).body
      .data.items;
    expect(
      frozen.find((row: any) => row.locationId === String(fixture.target)),
    ).toMatchObject({ balances: 0, frozen: true });
    const assigned = await db.user_roles.findFirstOrThrow({
      where: { user_id: fixture.actor },
    });
    await db.withActor(fixture.actor, (tx) =>
      tx.role_permissions.deleteMany({
        where: {
          role_id: assigned.role_id,
          permission: { code: 'LOCATION.READ' },
        },
      }),
    );
    await get('inventory/location-summary').expect(403);
    const csv = (
      await get('inventory/export', { skuId: fixture.sku }).expect(200)
    ).body.data;
    expect(csv.total).toBe(4);
    const source = await db.locations.findUniqueOrThrow({
      where: { id: BigInt(fixture.source) },
    });
    expect(csv.content).not.toContain(source.full_path);
  });

  it('validates picking deadlines, retains line shelf life and revalidates schedule before saving', async () => {
    const delivery = new Date(Date.now() + 86400000 * 2).toISOString();
    const due = new Date(Date.now() + 86400000).toISOString();
    const draft = {
      warehouseId: fixture.warehouse,
      customerName: 'Deadline',
      shippingAddress: 'Address',
      deliveryDate: delivery,
      pickingDueAt: due,
      items: [{ skuId: fixture.sku, quantity: '10', minimumShelfLifeDays: 7 }],
    };
    await post('outbound/orders', {
      ...draft,
      pickingDueAt: new Date(Date.now() + 86400000 * 3).toISOString(),
    }).expect(400);
    const order = (await post('outbound/orders', draft).expect(201)).body.data;
    expect(order.pickingDueAt).toBe(due);
    expect(order.items[0].minimumShelfLifeDays).toBe(7);
    await allocate(order.orderNo);
    await request(app.getHttpServer())
      .patch(`/api/outbound/orders/${order.id}/schedule`)
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .send({
        warehouseId: String(fixture.warehouse),
        deliveryDate: '2100-01-01T00:00:00Z',
        pickingDueAt: null,
      })
      .expect(409);
    expect(
      (await get(`outbound/orders/${order.id}`).expect(200)).body.data
        .deliveryDate,
    ).toBe(delivery);
    await request(app.getHttpServer())
      .patch(`/api/outbound/orders/${order.id}/schedule`)
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .send({
        warehouseId: String(fixture.warehouse),
        deliveryDate: delivery,
        pickingDueAt: null,
      })
      .expect(200);
  });

  it('filters assigned and overdue orders within the warehouse', async () => {
    const order = await create();
    const dispatcher = await operationUser();
    await postAs(dispatcher.token, `operations/assignments/${order.id}`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      assignedTo: Number(fixture.actor),
    }).expect(201);
    await db.withActor(fixture.actor, (tx) =>
      tx.outbound_orders.update({
        where: { id: BigInt(order.id) },
        data: { picking_due_at: new Date(Date.now() - 60000) },
      }),
    );
    const filtered = (
      await get('outbound/orders', { onlyMine: true, overdue: true }).expect(
        200,
      )
    ).body.data;
    expect(filtered.pagination.total).toBe(1);
    expect(filtered.items[0].id).toBe(order.id);
    expect(filtered.items[0].pickingOverdue).toBe(true);
    expect(
      (
        await get('outbound/orders', {
          onlyMine: true,
          overdue: true,
          status: 'SHIPPED',
        }).expect(200)
      ).body.data.pagination.total,
    ).toBe(0);
  });

  it('requires manager and customer evidence for substitution, persists ratio/price and prevents rewriting the agreement', async () => {
    const order = await create(30);
    await allocate(order.orderNo);
    const body = {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      lineId: order.items[0].lineId,
      skuId: fixture.sku,
      action: 'SUBSTITUTION',
      substituteSkuId: fixture.substitute,
      ...substitutionEvidence(),
      equivalentFactor: '2',
    };
    await post('outbound/handle-shortage', body).expect(403);
    await authorizeSubstitution();
    await post('outbound/handle-shortage', {
      ...body,
      customerConfirmation: '',
    }).expect(400);
    const result = (await post('outbound/handle-shortage', body).expect(200))
      .body.data;
    expect(result.substitutionAgreement).toMatchObject({
      equivalentFactor: '2',
      originalBaseQuantity: '5',
      replacementBaseQuantity: '2.5',
    });
    const agreement =
      await db.outbound_substitution_agreements.findFirstOrThrow({
        where: { order_id: BigInt(order.id) },
      });
    expect(agreement.created_by).toBe(fixture.actor);
    expect(agreement.replacement_base_quantity.toString()).toBe('2.5');
    await expect(
      db.withActor(fixture.actor, (tx) =>
        tx.outbound_substitution_agreements.update({
          where: { id: agreement.id },
          data: { customer_confirmation: 'changed' },
        }),
      ),
    ).rejects.toThrow(/immutable/);
    await expect(
      db.outbound_substitution_agreements.delete({
        where: { id: agreement.id },
      }),
    ).rejects.toThrow(/immutable/);
  });

  it('persists an order with line IDs; reads, filters, edits and cancels it', async () => {
    const order = await create();
    expect(order.items[0].lineId).toBeGreaterThan(0);
    expect(
      (await get(`outbound/orders/${order.id}`).expect(200)).body.data.orderNo,
    ).toBe(order.orderNo);
    const list = (
      await get('outbound/orders', {
        search: order.orderNo,
        pageSize: 1,
      }).expect(200)
    ).body.data;
    expect(list.pagination.total).toBe(1);
    expect(list.stats.DRAFT).toBe(1);
    await request(app.getHttpServer())
      .patch(`/api/outbound/orders/${order.id}`)
      .set('Authorization', `Bearer ${fixture.token}`)
      .send({
        warehouseId: fixture.warehouse,
        customerName: 'Updated',
        shippingAddress: 'Address',
        items: [{ skuId: fixture.sku, quantity: 8 }],
      })
      .expect(200);
    await post(`outbound/orders/${order.id}/cancel`, {}).expect(200);
    expect(
      (await get(`outbound/orders/${order.id}`).expect(200)).body.data.status,
    ).toBe('CANCELLED');
  });

  it('rejects empty/negative form data, nonexistent orders, and cross-warehouse headers', async () => {
    await post('outbound/orders', {
      warehouseId: fixture.warehouse,
      customerName: 'C',
      deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
      shippingAddress: 'A',
      items: [],
    }).expect(400);
    await post('outbound/orders', {
      warehouseId: fixture.warehouse,
      customerName: 'C',
      deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
      shippingAddress: 'A',
      items: [{ skuId: fixture.sku, quantity: 1, unitPrice: -1 }],
    }).expect(400);
    await get('outbound/orders/99999999').expect(404);
    await post('outbound/allocate', {
      warehouseId: fixture.otherWarehouse,
      items: [{ skuId: fixture.sku, quantity: 1 }],
    }).expect(403);
    await request(app.getHttpServer()).get('/api/outbound/orders').expect(401);
  });

  it('excludes expired/inactive lots and shares FEFO stock between duplicate SKU lines', async () => {
    const response = await post('outbound/allocate', {
      warehouseId: fixture.warehouse,
      deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
      items: [
        { skuId: fixture.sku, quantity: 20 },
        { skuId: fixture.sku, quantity: 20 },
      ],
    }).expect(200);
    expect(response.body.data.items.map((l: any) => l.allocatedTotal)).toEqual([
      20, 5,
    ]);
    expect(response.body.data.items[1].shortageQty).toBe(15);
    expect(
      response.body.data.items
        .flatMap((l: any) => l.allocations)
        .every((a: any) => a.lotId === fixture.lot),
    ).toBe(true);
  });

  it('replays reserve without double holding and releases the order atomically', async () => {
    const order = await create();
    const plan = await allocate(order.orderNo);
    await reserve(order.orderNo, plan);
    const replay = await reserve(order.orderNo, plan);
    expect(replay.replayed).toBe(true);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.toNumber(),
    ).toBe(10);
    await post(`outbound/orders/${order.id}/release`, {}).expect(200);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.isZero(),
    ).toBe(true);
    expect(
      await db.inventory_reservations.count({
        where: { reference_id: order.orderNo, status: 'ACTIVE' },
      }),
    ).toBe(0);
  });

  it('serializes competing reservations and never reserves more than on-hand', async () => {
    const a = await create(20);
    const b = await create(20);
    const pa = await allocate(a.orderNo);
    const pb = await allocate(b.orderNo);
    const payload = (order: any, plan: any) => ({
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      allocations: plan.items[0].allocations.map((i: any) => ({
        inventoryId: i.inventoryId,
        quantity: i.allocatedQuantity,
      })),
    });
    const responses = await Promise.all([
      post('outbound/reserve', payload(a, pa)),
      post('outbound/reserve', payload(b, pb)),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    const inventory = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(fixture.inventory) },
    });
    expect(inventory.qty_reserved.toNumber()).toBe(20);
  });

  it('picks part of a reservation, replays its key, then completes and packs/ships once', async () => {
    const { order, allocation } = await ready();
    const key = randomUUID();
    const partial = (await pick(order.orderNo, allocation, 4, key).expect(201))
      .body.data;
    expect(partial.status).toBe('PICKING');
    expect(partial.progress.pickingPercent).toBe(40);
    const inv = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(fixture.inventory) },
    });
    const sourceRes = await db.inventory_reservations.findFirstOrThrow({
      where: {
        inventory_id: inv.id,
        reference_id: order.orderNo,
        status: 'ACTIVE',
      },
    });
    expect(inv.qty_reserved.toNumber()).toBe(6);
    expect(sourceRes.quantity.toNumber()).toBe(6);
    expect(
      (await pick(order.orderNo, allocation, 4, key).expect(201)).body.data
        .replayed,
    ).toBe(true);
    await pick(order.orderNo, allocation, 5, key).expect(409);
    await pick(order.orderNo, allocation, 6).expect(201);
    await post('outbound/catch-weight', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      lineId: order.items[0].lineId,
      skuId: fixture.sku,
      uomId: fixture.uom,
      theoreticalQuantity: 10,
      actualWeight: 10.3,
    }).expect(200);
    const packageData = (
      await post('outbound/packages', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        weight: 10.3,
        label: 'Carton 1',
        items: [{ allocationId: allocation.allocationId, quantity: 10.3 }],
      }).expect(201)
    ).body.data;
    await post(`outbound/packages/${packageData.id}/confirm`, {}).expect(200);
    const packedReplay = (
      await post(`outbound/packages/${packageData.id}/confirm`, {}).expect(200)
    ).body.data;
    expect(packedReplay.status).toBe('PACKED');
    expect(packedReplay.replayed).toBe(true);
    expect(packedReplay.orderNo).toBe(order.orderNo);
    const shipBody = {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      stagingLocationId: fixture.staging,
      carrierName: 'Carrier',
      trackingNumber: 'TRACK',
      items: [{ skuId: fixture.sku, lotId: fixture.lot, quantity: 10.3 }],
    };
    expect(
      (await post('outbound/ship', shipBody).expect(201)).body.data.status,
    ).toBe('SHIPPED');
    expect(
      (await post('outbound/ship', shipBody).expect(201)).body.data.replayed,
    ).toBe(true);
    expect(
      await db.stock_ledger.count({
        where: { reference_id: order.orderNo, movement_type: { code: 'SHIP' } },
      }),
    ).toBe(1);
    expect(
      await db.inventory_reservations.count({
        where: { reference_id: order.orderNo, status: 'ACTIVE' },
      }),
    ).toBe(0);
    expect(
      (await get(`outbound/orders/${order.id}/packages`).expect(200)).body
        .data[0].status,
    ).toBe('SHIPPED');
  });

  it('rejects picking without reservations, over-picking, wrong staging and over-packing', async () => {
    const plain = await create();
    await pick(
      plain.orderNo,
      { allocationId: 999999, inventoryId: fixture.inventory },
      1,
    ).expect(409);
    const { order, allocation } = await ready();
    await pick(order.orderNo, allocation, 11).expect(409);
    await post('outbound/confirm-pick', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      stagingLocationId: fixture.target,
      requestKey: randomUUID(),
      picks: [
        {
          inventoryId: fixture.inventory,
          allocationId: allocation.allocationId,
          pickedQuantity: 10,
        },
      ],
    }).expect(400);
    await pick(order.orderNo, allocation, 10).expect(201);
    await post('outbound/packages', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      items: [{ allocationId: allocation.allocationId, quantity: 11 }],
    }).expect(409);
    await post('outbound/ship', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      stagingLocationId: fixture.staging,
      carrierName: 'C',
      items: [{ skuId: fixture.sku, lotId: fixture.lot, quantity: 10 }],
    }).expect(409);
  });

  it('keeps staged stock reserved for its order and restores stock when cancelling a partial pick', async () => {
    const { order, allocation } = await ready();
    await pick(order.orderNo, allocation, 4).expect(201);
    const staged = await db.inventory.findFirstOrThrow({
      where: {
        location_id: BigInt(fixture.staging),
        sku_id: BigInt(fixture.sku),
        lot_id: BigInt(fixture.lot),
      },
    });
    expect(staged.qty_reserved.toNumber()).toBe(4);
    await post('transfer/request', {
      warehouseId: fixture.warehouse,
      fromLocationId: fixture.staging,
      toLocationId: fixture.target,
      skuId: fixture.sku,
      lotId: fixture.lot,
      quantity: 1,
    }).expect(409);
    await post(`outbound/orders/${order.id}/cancel`, {}).expect(200);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_on_hand.toNumber(),
    ).toBe(25);
    expect(
      await db.inventory_reservations.count({
        where: { reference_id: order.orderNo, status: 'ACTIVE' },
      }),
    ).toBe(0);
  });

  it.each(['SHORT_SHIP', 'SUBSTITUTION', 'BACKORDER'])(
    'persists shortage action %s using server stock rather than client quantities',
    async (action) => {
      const order = await create(30);
      await allocate(order.orderNo);
      if (action === 'SUBSTITUTION') await authorizeSubstitution();
      const result = (
        await post('outbound/handle-shortage', {
          warehouseId: fixture.warehouse,
          orderNo: order.orderNo,
          lineId: order.items[0].lineId,
          skuId: fixture.sku,
          requestedQuantity: 900,
          availableQuantity: 0,
          action,
          ...(action === 'SUBSTITUTION'
            ? { substituteSkuId: fixture.substitute, ...substitutionEvidence() }
            : {}),
        }).expect(200)
      ).body.data;
      expect(result.shortageQuantity).toBe(5);
      expect(result.fulfilledQuantity).toBe(25);
      expect(result.order.status).toBe('RESERVED');
      expect(result.order.items[0].targetQuantity).toBe('25');
      expect(
        await db.outbound_shortage_actions.count({
          where: { line_id: BigInt(order.items[0].lineId) },
        }),
      ).toBe(1);
      if (action === 'SUBSTITUTION') expect(result.order.items).toHaveLength(2);
      if (action === 'BACKORDER')
        expect(
          (await get(`outbound/orders/${result.backorderId}`).expect(200)).body
            .data.parentOrderId,
        ).toBe(order.id);
    },
  );

  it('persists multi-line transfers including null-lot SKUs and confirms them only once', async () => {
    const dto = {
      warehouseId: fixture.warehouse,
      items: [
        {
          skuId: fixture.sku,
          lotId: fixture.lot,
          fromLocationId: fixture.source,
          toLocationId: fixture.target,
          quantity: 3,
        },
        {
          skuId: fixture.noLot,
          fromLocationId: fixture.source,
          toLocationId: fixture.target,
          quantity: 4,
        },
      ],
    };
    const task = (await post('transfer/requests', dto).expect(201)).body.data;
    expect(task.status).toBe('REQUESTED');
    expect(
      (await get(`transfer/requests/${task.id}`).expect(200)).body.data.items,
    ).toHaveLength(2);
    await post(`transfer/requests/${task.id}/start`, {}).expect(200);
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(200);
    expect(
      (await post(`transfer/requests/${task.id}/confirm`, {}).expect(200)).body
        .data.replayed,
    ).toBe(true);
    expect(
      await db.stock_ledger.count({ where: { reference_id: task.taskNo } }),
    ).toBe(4);
    const noLot = await db.inventory.findFirstOrThrow({
      where: {
        location_id: BigInt(fixture.target),
        sku_id: BigInt(fixture.noLot),
        lot_id: null,
      },
    });
    expect(noLot.qty_on_hand.toNumber()).toBe(4);
  });

  it('rolls back all transfer lines when a later target exceeds capacity', async () => {
    const task = (
      await post('transfer/requests', {
        warehouseId: fixture.warehouse,
        items: [
          {
            skuId: fixture.sku,
            lotId: fixture.lot,
            fromLocationId: fixture.source,
            toLocationId: fixture.target,
            quantity: 3,
          },
          {
            skuId: fixture.noLot,
            fromLocationId: fixture.source,
            toLocationId: fixture.target,
            quantity: 4,
          },
        ],
      }).expect(201)
    ).body.data;
    await db.withActor(fixture.actor, (tx) =>
      tx.locations.update({
        where: { id: BigInt(fixture.target) },
        data: { max_weight: 5 },
      }),
    );
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(400);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_on_hand.toNumber(),
    ).toBe(25);
    expect(
      await db.stock_ledger.count({ where: { reference_id: task.taskNo } }),
    ).toBe(0);
    expect(
      (await get(`transfer/requests/${task.id}`).expect(200)).body.data.status,
    ).toBe('REQUESTED');
  });

  it('creates/starts/confirms a putaway task; suggestions exclude non-BIN and insufficient capacity', async () => {
    await db.withActor(fixture.actor, (tx) =>
      tx.locations.update({
        where: { id: BigInt(fixture.target) },
        data: { max_weight: 5 },
      }),
    );
    const suggestions = (
      await post('inbound/putaway/suggest', {
        warehouseId: fixture.warehouse,
        skuId: fixture.sku,
        quantity: 6,
      }).expect(200)
    ).body.data.recommendedLocations;
    expect(suggestions.some((s: any) => s.locationId === fixture.target)).toBe(
      false,
    );
    expect(suggestions.filter((s: any) => s.isRecommended)).toHaveLength(1);
    const task = (
      await post('inbound/putaway/tasks', {
        warehouseId: fixture.warehouse,
        items: [
          {
            skuId: fixture.sku,
            lotId: fixture.lot,
            fromLocationId: fixture.recv,
            toLocationId: fixture.source,
            quantity: 4,
          },
        ],
      }).expect(201)
    ).body.data;
    await post(`inbound/putaway/tasks/${task.id}/start`, {}).expect(200);
    await post(`inbound/putaway/tasks/${task.id}/confirm`, {}).expect(200);
    expect(
      (await get('inbound/putaway/tasks', { status: 'CONFIRMED' }).expect(200))
        .body.data.pagination.total,
    ).toBe(1);
    expect(
      await db.stock_ledger.count({ where: { reference_id: task.taskNo } }),
    ).toBe(2);
    await post('inbound/putaway/tasks', {
      warehouseId: fixture.warehouse,
      items: [
        {
          skuId: fixture.sku,
          lotId: fixture.lot,
          fromLocationId: fixture.source,
          toLocationId: fixture.recv,
          quantity: 1,
        },
      ],
    }).expect(400);
  });
  it('calculates shortage across repeated SKU lines and preserves existing holds', async () => {
    const order = (
      await post('outbound/orders', {
        warehouseId: fixture.warehouse,
        customerName: 'C',
        deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
        shippingAddress: 'A',
        items: [
          { skuId: fixture.sku, quantity: 20 },
          { skuId: fixture.sku, quantity: 20 },
        ],
      }).expect(201)
    ).body.data;
    await allocate(order.orderNo);
    const result = (
      await post('outbound/handle-shortage', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        skuId: fixture.sku,
        lineId: order.items[1].lineId,
        action: 'SHORT_SHIP',
      }).expect(200)
    ).body.data;
    expect(result.shortageQuantity).toBe(15);
    expect(
      result.order.items.map((line: any) => Number(line.targetQuantity)),
    ).toEqual([20, 5]);
    expect(
      result.order.items.map((line: any) => line.reservedQuantity),
    ).toEqual([20, 5]);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.toNumber(),
    ).toBe(25);
  });

  it('reallocates a released line while retaining other reservations', async () => {
    const order = (
      await post('outbound/orders', {
        warehouseId: fixture.warehouse,
        customerName: 'C',
        deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
        shippingAddress: 'A',
        items: [
          { skuId: fixture.sku, quantity: 10 },
          { skuId: fixture.sku, quantity: 10 },
        ],
      }).expect(201)
    ).body.data;
    const planned = await allocate(order.orderNo);
    expect(
      (await get(`outbound/orders/${order.id}`).expect(200)).body.data.items[0]
        .reservedQuantity,
    ).toBe(0);
    const held = await reserve(order.orderNo, planned);
    const reservationId = held.items[1].allocations.find(
      (a: any) => a.status === 'RESERVED',
    ).reservationId;
    expect(
      (
        await post(
          `outbound/orders/${order.id}/reservations/${reservationId}/release`,
          {},
        ).expect(200)
      ).body.data.status,
    ).toBe('SHORTAGE');
    const retained = held.items[0].allocations[0].reservationId;
    const replanned = await allocate(order.orderNo);
    const restored = await reserve(order.orderNo, replanned);
    expect(restored.status).toBe('RESERVED');
    expect(
      restored.items[0].allocations.find((a: any) => a.status === 'RESERVED')
        .reservationId,
    ).toBe(retained);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.toNumber(),
    ).toBe(20);
  });

  it('cancels an entirely unfulfillable short shipment and persists its history', async () => {
    const other = await create(25);
    await reserve(other.orderNo, await allocate(other.orderNo));
    const order = await create(5);
    const result = (
      await post('outbound/handle-shortage', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        skuId: fixture.sku,
        action: 'SHORT_SHIP',
      }).expect(200)
    ).body.data;
    expect(result.shortageQuantity).toBe(5);
    expect(result.order.status).toBe('CANCELLED');
    expect(result.order.items[0].shortageActions).toHaveLength(1);
  });

  it('requires a saved transfer and rejects reuse of its number with different content', async () => {
    const payload = {
      warehouseId: fixture.warehouse,
      transferNo: `TR-${randomUUID()}`,
      fromLocationId: fixture.source,
      toLocationId: fixture.target,
      skuId: fixture.noLot,
      quantity: 2,
    };
    await post('transfer/confirm', payload).expect(404);
    await post('transfer/request', payload).expect(201);
    await post('transfer/confirm', { ...payload, quantity: 3 }).expect(409);
    await post('transfer/confirm', payload).expect(201);
  });
  it('enforces outbound action permissions with real JWT authentication', async () => {
    const order = await create();
    const plan = await allocate(order.orderNo);
    const assignment = await db.user_roles.findFirstOrThrow({
      where: { user_id: fixture.actor },
    });
    await db.withActor(fixture.actor, (tx) =>
      tx.role_permissions.deleteMany({
        where: {
          role_id: assignment.role_id,
          permission: { code: 'OUTBOUND.RESERVE' },
        },
      }),
    );
    await get(`outbound/orders/${order.id}`).expect(200);
    await post('outbound/reserve', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      allocations: plan.items[0].allocations.map((a: any) => ({
        inventoryId: a.inventoryId,
        quantity: a.allocatedQuantity,
      })),
    }).expect(403);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.isZero(),
    ).toBe(true);
  });

  it('returns picking progress from saved tasks with task-status filters and pagination', async () => {
    const { order, allocation, task } = await ready();
    await post(`outbound/pick-tasks/${task.id}/start`, {}).expect(200);
    await pick(order.orderNo, allocation, 4).expect(201);
    const list = (
      await get('outbound/pick-tasks', {
        status: 'IN_PROGRESS',
        pageSize: 1,
        search: task.taskNo,
      }).expect(200)
    ).body.data;
    expect(list.pagination.total).toBe(1);
    expect(list.stats.IN_PROGRESS).toBe(1);
    expect(list.items[0].progress.pickingPercent).toBe(40);
    expect(
      (await get(`outbound/pick-tasks/${task.id}`).expect(200)).body.data
        .orderId,
    ).toBe(order.orderId);
    const reservations = (
      await get(`outbound/orders/${order.id}/reservations`).expect(200)
    ).body.data;
    expect(reservations[0].sourceReservation.quantity).toBe('6');
    expect(reservations[0].stagingReservation.quantity).toBe('4');
  });

  it('requires explicit warehouse query on action POSTs and bounds persisted form strings', async () => {
    const order = await create();
    await request(app.getHttpServer())
      .post(`/api/outbound/orders/${order.id}/cancel`)
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .send({})
      .expect(400);
    await post('outbound/orders', {
      warehouseId: fixture.warehouse,
      customerName: 'X'.repeat(201),
      shippingAddress: 'A',
      items: [{ skuId: fixture.sku, quantity: 1 }],
    }).expect(400);
    expect(
      (await get(`outbound/orders/${order.id}`).expect(200)).body.data.status,
    ).toBe('DRAFT');
  });

  it('exposes usable Swagger response schemas, request keys and warehouse parameters', () => {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .addBearerAuth({ type: 'http', scheme: 'bearer' }, 'access-token')
        .build(),
    );
    const orderResponse = doc.paths['/api/outbound/orders/{id}'].get!.responses[
      '200'
    ] as any;
    expect(
      orderResponse.content['application/json'].schema.properties.data.$ref,
    ).toBe('#/components/schemas/WorkflowOrderDto');
    expect(
      doc.paths['/api/outbound/orders/{id}/cancel'].post!.parameters,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'warehouseId',
          in: 'query',
          required: true,
        }),
      ]),
    );
    expect((doc.components!.schemas!.ConfirmPickDto as any).required).toContain(
      'requestKey',
    );
    expect(
      (doc.components!.schemas!.WorkflowOrderDto as any).properties.progress
        .$ref,
    ).toContain('WorkflowProgressDto');
    expect(
      doc.paths['/api/transfer/requests/{id}/confirm'].post!.responses['409'],
    ).toBeDefined();
  });
  it('loads received stock for a confirmed receipt and persists its putaway reference', async () => {
    const supplier = await db.withActor(fixture.actor, (tx) =>
      tx.suppliers.create({
        data: {
          code: randomUUID().slice(0, 20),
          name: 'Test supplier',
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
    );
    const lot = await db.lots.findUniqueOrThrow({
      where: { id: BigInt(fixture.lot) },
    });
    await db.withActor(fixture.actor, (tx) =>
      tx.sku_suppliers.create({
        data: {
          sku_id: BigInt(fixture.sku),
          supplier_id: supplier.id,
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
    );
    const receipt = (
      await post('inbound/receipts', {
        warehouseId: fixture.warehouse,
        supplierId: Number(supplier.id),
        items: [
          {
            skuId: fixture.sku,
            uomId: fixture.uom,
            expectedQuantity: 3,
            lotNo: lot.lot_no,
            expiryDate: '2099-01-01',
          },
        ],
      }).expect(201)
    ).body.data;
    await post('inbound/receipts/confirm', {
      warehouseId: fixture.warehouse,
      receiptId: receipt.id,
      receivedItems: [
        {
          lineId: receipt.items[0].id,
          skuId: fixture.sku,
          uomId: fixture.uom,
          receivedQuantity: 3,
          lotNo: lot.lot_no,
          expiryDate: '2099-01-01',
          locationId: fixture.recv,
        },
      ],
    }).expect(201);
    const pending = (
      await get('inbound/putaway/pending-stock', {
        receiptId: receipt.id,
      }).expect(200)
    ).body.data;
    expect(pending).toHaveLength(1);
    expect(pending[0].skuId).toBe(fixture.sku);
    expect(pending[0].qtyAvailable).toBe('13');
    const task = (
      await post('inbound/putaway/tasks', {
        warehouseId: fixture.warehouse,
        receiptId: receipt.id,
        items: [
          {
            skuId: fixture.sku,
            lotId: fixture.lot,
            fromLocationId: fixture.recv,
            toLocationId: fixture.target,
            quantity: 2,
          },
        ],
      }).expect(201)
    ).body.data;
    expect(task.receiptId).toBe(receipt.id);
    await post(`inbound/putaway/tasks/${task.id}/confirm`, {}).expect(200);
    await get('inbound/putaway/pending-stock', { receiptId: 999999999 }).expect(
      404,
    );
  });

  it('edits and cancels a requested transfer without moving inventory', async () => {
    const payload = {
      warehouseId: fixture.warehouse,
      items: [
        {
          skuId: fixture.noLot,
          fromLocationId: fixture.source,
          toLocationId: fixture.target,
          quantity: 2,
        },
      ],
    };
    const task = (await post('transfer/requests', payload).expect(201)).body
      .data;
    const updated = (
      await request(app.getHttpServer())
        .patch(`/api/transfer/requests/${task.id}`)
        .set('Authorization', `Bearer ${fixture.token}`)
        .send({ ...payload, items: [{ ...payload.items[0], quantity: 3 }] })
        .expect(200)
    ).body.data;
    expect(updated.items[0].quantity).toBe('3');
    await post(`transfer/requests/${task.id}/cancel`, {}).expect(200);
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(409);
    expect(
      await db.stock_ledger.count({ where: { reference_id: task.taskNo } }),
    ).toBe(0);
  });
  it('prevents splitting one order across staging bins that cannot ship together', async () => {
    const order = (
      await post('outbound/orders', {
        warehouseId: fixture.warehouse,
        customerName: 'C',
        deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
        shippingAddress: 'A',
        items: [
          { skuId: fixture.sku, quantity: 5 },
          { skuId: fixture.sku, quantity: 5 },
        ],
      }).expect(201)
    ).body.data;
    const plan = await allocate(order.orderNo);
    await reserve(order.orderNo, plan);
    await post('outbound/pick-tasks', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
    }).expect(201);
    await approvePicking(order.id);
    await pick(order.orderNo, plan.items[0].allocations[0], 5).expect(201);
    await db.withActor(fixture.actor, (tx) =>
      tx.locations.update({
        where: { id: BigInt(fixture.target) },
        data: { purpose: 'STAGING' },
      }),
    );
    const second = plan.items[1].allocations[0];
    await post('outbound/confirm-pick', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      stagingLocationId: fixture.target,
      requestKey: randomUUID(),
      picks: [
        {
          allocationId: second.allocationId,
          inventoryId: second.inventoryId,
          pickedQuantity: 5,
        },
      ],
    }).expect(409);
    expect(
      (await get(`outbound/orders/${order.id}`).expect(200)).body.data.progress
        .pickedQuantity,
    ).toBe(5);
  });
  const packedForDispatch = async (actual = 10) => {
    const { order, allocation } = await ready(10);
    await pick(order.orderNo, allocation, 10).expect(201);
    await weigh(order, actual, 10);
    const packs = [];
    for (const quantity of [
      6,
      new Prisma.Decimal(actual).minus(6).toNumber(),
    ]) {
      const pack = (
        await post('outbound/packages', {
          warehouseId: fixture.warehouse,
          orderNo: order.orderNo,
          packageNo: randomUUID(),
          weight: quantity,
          items: [{ allocationId: allocation.allocationId, quantity }],
        }).expect(201)
      ).body.data;
      await post(`outbound/packages/${pack.id}/confirm`, {}).expect(200);
      packs.push(pack);
    }
    return { order, packs };
  };
  const dispatchBody = (order: any, pack: any, requestId = randomUUID()) => ({
    warehouseId: String(fixture.warehouse),
    orderNo: order.orderNo,
    requestId,
    packageIds: [String(pack.id)],
    carrierName: 'Dispatch carrier',
    trackingNumber: 'Tracking',
  });

  it('dispatches selected packages, holds the remainder at staging, and replays without another stock write', async () => {
    const { order, packs } = await packedForDispatch();
    const body = dispatchBody(order, packs[0]);
    const first = (await post('outbound/dispatches', body).expect(200)).body
      .data;
    expect(first.order.status).toBe('PARTIALLY_SHIPPED');
    expect(first.order.progress.shippedQuantity).toBe(6);
    expect(first.order.items[0].reservedQuantity).toBe(4);
    expect(first.dispatch.packages[0]).toMatchObject({
      packageId: String(packs[0].id),
      weight: '6',
    });
    expect(first.dispatch.packages[0].contents[0].quantity).toBe('6');
    const staged = await db.inventory.findFirstOrThrow({
      where: {
        location_id: BigInt(fixture.staging),
        sku_id: BigInt(fixture.sku),
        lot_id: BigInt(fixture.lot),
      },
    });
    expect(staged.qty_on_hand.toString()).toBe('4');
    expect(staged.qty_reserved.toString()).toBe('4');
    const count = await db.stock_ledger.count({
      where: { reference_id: order.orderNo },
    });
    expect(
      (await post('outbound/dispatches', body).expect(200)).body.data.replayed,
    ).toBe(true);
    expect(
      await db.stock_ledger.count({ where: { reference_id: order.orderNo } }),
    ).toBe(count);
    await post('outbound/dispatches', {
      ...body,
      carrierName: 'Different',
    }).expect(409);
    await post('outbound/dispatches', dispatchBody(order, packs[0])).expect(
      409,
    );
    const quota = (
      await get(`outbound/orders/${order.id}/returnable-items`).expect(200)
    ).body.data;
    expect(quota.items[0].remainingQuantity).toBe('6');
    await post('outbound/returns', returnBody(order, 7)).expect(400);
    const eligible = (
      await get('outbound/orders', { returnable: true }).expect(200)
    ).body.data;
    expect(eligible.items.some((row: any) => row.id === order.id)).toBe(true);
    const last = (
      await post('outbound/dispatches', dispatchBody(order, packs[1])).expect(
        200,
      )
    ).body.data;
    expect(last.order.status).toBe('SHIPPED');
    expect(last.order.progress.shippedQuantity).toBe(10);
    expect(last.order.items[0].reservedQuantity).toBe(0);
    const history = (
      await get(`outbound/orders/${order.id}/dispatches`, {
        warehouseId: String(fixture.warehouse),
        pageSize: 1,
        page: 2,
      }).expect(200)
    ).body.data;
    expect(history.items).toHaveLength(1);
    expect(history.pagination.total).toBe(2);
    await expect(
      db.outbound_dispatches.update({
        where: { id: BigInt(first.dispatch.id) },
        data: { carrier_name: 'Mutated' },
      }),
    ).rejects.toThrow('append-only');
  });

  it('serializes competing dispatches and keeps catch-weight decimals exact across packages', async () => {
    const { order, packs } = await packedForDispatch(9.7);
    const responses = await Promise.all([
      post('outbound/dispatches', dispatchBody(order, packs[0])),
      post('outbound/dispatches', dispatchBody(order, packs[0])),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
    const staged = await db.inventory.findFirstOrThrow({
      where: {
        location_id: BigInt(fixture.staging),
        sku_id: BigInt(fixture.sku),
        lot_id: BigInt(fixture.lot),
      },
    });
    expect(staged.qty_on_hand.toString()).toBe('3.7');
    expect(staged.qty_reserved.toString()).toBe('3.7');
    const done = (
      await post('outbound/dispatches', dispatchBody(order, packs[1])).expect(
        200,
      )
    ).body.data;
    expect(done.order.status).toBe('SHIPPED');
    expect(done.order.progress.shippedQuantity).toBe(9.7);
    expect(done.dispatch.packages[0].contents[0].quantity).toBe('3.7');
  });

  const shipped = async (quantity = 10) => {
    const { order, allocation } = await ready(quantity);
    await pick(order.orderNo, allocation, quantity).expect(201);
    await post('outbound/catch-weight', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      lineId: order.items[0].lineId,
      skuId: fixture.sku,
      uomId: fixture.uom,
      theoreticalQuantity: quantity,
      actualWeight: quantity,
    }).expect(200);
    const pack = (
      await post('outbound/packages', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        weight: quantity,
        items: [{ allocationId: allocation.allocationId, quantity }],
      }).expect(201)
    ).body.data;
    await post(`outbound/packages/${pack.id}/confirm`, {}).expect(200);
    await post('outbound/ship', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      stagingLocationId: fixture.staging,
      carrierName: 'Test carrier',
      items: [{ skuId: fixture.sku, lotId: fixture.lot, quantity }],
    }).expect(201);
    return order;
  };
  const returnBody = (order: any, quantity = 3, returnNo = randomUUID()) => ({
    warehouseId: fixture.warehouse,
    returnNo,
    originalOrderNo: order.orderNo,
    returnReason: 'Packaging damaged',
    note: 'Inspected',
    items: [
      {
        skuId: fixture.sku,
        lotId: fixture.lot,
        orderLineId: String(order.items[0].lineId),
        returnedQuantity: quantity,
        disposition: 'RESTOCK',
        targetLocationId: fixture.target,
      },
    ],
  });
  const returnBin = async (purpose: string) => {
    const source = await db.locations.findUniqueOrThrow({
      where: { id: BigInt(fixture.source) },
    });
    return db.withActor(fixture.actor, (tx) =>
      tx.locations.create({
        data: {
          warehouse_id: BigInt(fixture.warehouse),
          parent_id: source.parent_id,
          location_type: 'BIN',
          purpose,
          is_pickable: false,
          code: `RET-${randomUUID().slice(0, 8)}`,
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
    );
  };

  it('persists linked return receipts, replays requests, enforces cumulative quota, and groups documents before pagination', async () => {
    const order = await shipped();
    const body = returnBody(order, 3);
    body.items.push({ ...body.items[0], returnedQuantity: 2 });
    const received = (await post('outbound/returns', body).expect(201)).body
      .data;
    expect(received.items).toHaveLength(2);
    expect(received.originalOrderNo).toBe(order.orderNo);
    expect(
      (await post('outbound/returns', body).expect(201)).body.data.replayed,
    ).toBe(true);
    await post('outbound/returns', { ...body, returnReason: 'Changed' }).expect(
      409,
    );
    await post('outbound/returns', returnBody(order, 6)).expect(400);
    const quota = (
      await get(`outbound/orders/${order.id}/returnable-items`).expect(200)
    ).body.data;
    expect(quota.items[0].remainingQuantity).toBe('5');
    const second = returnBody(order, 1);
    await post('outbound/returns', second).expect(201);
    const list = (
      await get('reports/stock-ledger', {
        transactionType: 'RETURN',
        limit: 1,
      }).expect(200)
    ).body.data;
    expect(list.pagination.total).toBe(2);
    expect(list.items).toHaveLength(1);
    expect(list.items[0].returnNo).toBe(second.returnNo);
    const detail = (await get(`outbound/returns/${body.returnNo}`).expect(200))
      .body.data;
    expect(detail.note).toBe('Inspected');
    expect(detail.legacyUnlinked).toBe(false);
    const rows = await db.stock_ledger.findMany({
      where: { reference_id: body.returnNo },
    });
    expect(new Set(rows.map((r) => r.transaction_group_id)).size).toBe(1);
    expect(
      rows.every((r) => r.reference_line_id === String(order.items[0].lineId)),
    ).toBe(true);
    const raw = (
      await get('reports/stock-ledger-history', {
        referenceId: body.returnNo,
        limit: 1,
      }).expect(200)
    ).body.data;
    expect(raw.pagination.total).toBe(2);
    expect(raw.summary.totalInQuantity).toBe(5);
  });

  it('serializes two return requests and same-number retries without exceeding shipped stock', async () => {
    const order = await shipped();
    const results = await Promise.all([
      post('outbound/returns', returnBody(order, 6)),
      post('outbound/returns', returnBody(order, 6)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    const same = returnBody(order, 4);
    const replays = await Promise.all([
      post('outbound/returns', same),
      post('outbound/returns', same),
    ]);
    expect(replays.map((r) => r.status)).toEqual([201, 201]);
    expect(replays.filter((r) => r.body.data.replayed).length).toBe(1);
    const quota = (
      await get(`outbound/orders/${order.id}/returnable-items`).expect(200)
    ).body.data;
    expect(quota.items[0].returnedQuantity).toBe('10');
    expect(
      await db.stock_ledger.count({ where: { reference_id: same.returnNo } }),
    ).toBe(1);
  });

  it('rejects invalid source/state/lot/destination and rolls back a receipt with a later bad item', async () => {
    const draft = await create();
    await post('outbound/returns', returnBody(draft)).expect(400);
    const order = await shipped();
    const body = returnBody(order);
    body.items.push({ ...body.items[0], lotId: 99999999 });
    await post('outbound/returns', body).expect(400);
    expect(
      await db.stock_ledger.count({ where: { reference_id: body.returnNo } }),
    ).toBe(0);
    await post('outbound/returns', {
      ...returnBody(order),
      items: [
        { ...returnBody(order).items[0], targetLocationId: fixture.recv },
      ],
    }).expect(400);
    const foreign = await db.withActor(fixture.actor, (tx) =>
      tx.locations.create({
        data: {
          warehouse_id: BigInt(fixture.otherWarehouse),
          location_type: 'ZONE',
          purpose: 'STORAGE',
          code: `FOREIGN-${randomUUID()}`,
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
    );
    await post('outbound/returns', {
      ...returnBody(order),
      items: [
        { ...returnBody(order).items[0], targetLocationId: Number(foreign.id) },
      ],
    }).expect(400);
    await post('outbound/returns', {
      ...returnBody(order),
      returnNo: undefined,
    }).expect(400);
  });

  it('moves only the pending QC quantity, records balanced pairs and does not double-count returns', async () => {
    const order = await shipped();
    const qcBin = await returnBin('QC'),
      damaged = await returnBin('DAMAGED');
    const body = returnBody(order, 4);
    body.items[0].disposition = 'QC_PENDING';
    body.items[0].targetLocationId = Number(qcBin.id);
    const received = (await post('outbound/returns', body).expect(201)).body
      .data;
    const qc = {
      warehouseId: fixture.warehouse,
      operationNo: randomUUID(),
      note: 'QC passed',
      items: [
        {
          receiptEntryId: received.items[0].receiptEntryId,
          quantity: 3,
          disposition: 'RESTOCK',
          targetLocationId: fixture.target,
        },
      ],
    };
    expect(
      (await post(`outbound/returns/${body.returnNo}/qc`, qc).expect(200)).body
        .data.items[0].qcRemainingQuantity,
    ).toBe(1);
    expect(
      (await post(`outbound/returns/${body.returnNo}/qc`, qc).expect(200)).body
        .data.replayed,
    ).toBe(true);
    await post(`outbound/returns/${body.returnNo}/qc`, {
      ...qc,
      operationNo: randomUUID(),
    }).expect(400);
    await post(`outbound/returns/${body.returnNo}/qc`, {
      ...qc,
      operationNo: randomUUID(),
      items: [
        {
          ...qc.items[0],
          quantity: 1,
          disposition: 'DAMAGED',
          targetLocationId: Number(damaged.id),
        },
      ],
    }).expect(200);
    const rows = await db.stock_ledger.findMany({
      where: {
        reference_id: body.returnNo,
        movement_type: { code: { in: ['RETURN_QC_IN', 'RETURN_QC_OUT'] } },
      },
    });
    expect(rows).toHaveLength(4);
    expect(
      rows
        .reduce((s, r) => s.plus(r.qty_change), new Prisma.Decimal(0))
        .toString(),
    ).toBe('0');
    expect(
      (await get(`outbound/orders/${order.id}/returnable-items`).expect(200))
        .body.data.items[0].remainingQuantity,
    ).toBe('6');
    await post(`outbound/returns/${body.returnNo}/reverse`, {
      warehouseId: fixture.warehouse,
      operationNo: randomUUID(),
      reason: 'mistake',
    }).expect(409);
  });

  it('reverses an unprocessed return atomically, restores quota and retains immutable intake entries', async () => {
    const order = await shipped();
    const body = returnBody(order, 4);
    await post('outbound/returns', body).expect(201);
    const rev = {
      warehouseId: fixture.warehouse,
      operationNo: randomUUID(),
      reason: 'received twice by mistake',
    };
    expect(
      (await post(`outbound/returns/${body.returnNo}/reverse`, rev).expect(200))
        .body.data.status,
    ).toBe('REVERSED');
    expect(
      (await post(`outbound/returns/${body.returnNo}/reverse`, rev).expect(200))
        .body.data.replayed,
    ).toBe(true);
    await post(`outbound/returns/${body.returnNo}/reverse`, {
      ...rev,
      operationNo: randomUUID(),
    }).expect(409);
    expect(
      (await get(`outbound/orders/${order.id}/returnable-items`).expect(200))
        .body.data.items[0].remainingQuantity,
    ).toBe('10');
    expect(
      await db.stock_ledger.count({ where: { reference_id: body.returnNo } }),
    ).toBe(2);
  });

  it('lists and cancels counts, freezes reservations/movements/returns, then releases the locations', async () => {
    const order = await shipped();
    const count = (
      await post('cycle-counts', {
        warehouseId: String(fixture.warehouse),
        locationId: String(fixture.target),
      }).expect(201)
    ).body.data;
    const list = (
      await get('cycle-counts', { status: 'IN_PROGRESS', limit: 1 }).expect(200)
    ).body.data;
    expect(list.pagination.total).toBe(1);
    expect(list.items[0].createdBy).toBe(String(fixture.actor));
    await post('outbound/returns', returnBody(order)).expect(409);
    await post(`cycle-counts/${count.id}/cancel`, {
      warehouseId: String(fixture.warehouse),
    }).expect(200);
    await post('outbound/returns', returnBody(order)).expect(201);
    await post(`cycle-counts/${count.id}/cancel`, {
      warehouseId: String(fixture.warehouse),
    }).expect(409);
    const sourceCount = (
      await post('cycle-counts', {
        warehouseId: String(fixture.warehouse),
        locationId: String(fixture.source),
      }).expect(201)
    ).body.data;
    const next = await create(1);
    const plan = await allocate(next.orderNo);
    await post('outbound/reserve', {
      warehouseId: fixture.warehouse,
      orderNo: next.orderNo,
      allocations: plan.items.flatMap((l: any) =>
        l.allocations.map((a: any) => ({
          inventoryId: a.inventoryId,
          quantity: a.allocatedQuantity,
        })),
      ),
    }).expect(409);
    await post(`cycle-counts/${sourceCount.id}/cancel`, {
      warehouseId: String(fixture.warehouse),
    }).expect(200);
    await reserve(next.orderNo, plan);
  });

  it('keeps pending adjustment metadata and lets a second operator approve through the common writer freeze guard', async () => {
    const count = (
      await post('cycle-counts', {
        warehouseId: String(fixture.warehouse),
        locationId: String(fixture.source),
      }).expect(201)
    ).body.data;
    const submitted = (
      await post(`cycle-counts/${count.id}/submit`, {
        warehouseId: String(fixture.warehouse),
        items: count.items.map((i: any) => ({
          itemId: i.id,
          countedQuantity:
            i.systemQuantity -
            (Number(i.inventoryId) === fixture.inventory ? 1 : 0),
        })),
      }).expect(201)
    ).body.data;
    expect(submitted.status).toBe('PENDING_APPROVAL');
    expect(submitted.adjustment.createdBy).toBe(String(fixture.actor));
    await post(`cycle-counts/${count.id}/cancel`, {
      warehouseId: String(fixture.warehouse),
    }).expect(409);
    await post(`cycle-counts/${count.id}/approve`, {}).expect(403);
    const assignment = await db.user_roles.findFirstOrThrow({
      where: { user_id: fixture.actor },
    });
    const approver = await db.withActor(fixture.actor, async (tx) => {
      const user = await tx.users.create({
        data: {
          username: `QA-${randomUUID()}`,
          email: `${randomUUID()}@example.invalid`,
          status: 'ACTIVE',
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      });
      await tx.user_roles.create({
        data: {
          user_id: user.id,
          role_id: assignment.role_id,
          warehouse_id: BigInt(fixture.warehouse),
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      });
      return user;
    });
    const response = await request(app.getHttpServer())
      .post(`/api/cycle-counts/${count.id}/approve`)
      .set(
        'Authorization',
        `Bearer ${app.get(TokenService).createTokens(approver.id.toString()).accessToken}`,
      )
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .send({})
      .expect(201);
    expect(response.body.data.status).toBe('COMPLETED');
    expect(response.body.data.adjustment.updatedBy).toBe(String(approver.id));
    expect(
      await db.cycle_count_location_locks.count({
        where: { cycle_count_id: BigInt(count.id) },
      }),
    ).toBe(0);
    expect(
      await db.stock_ledger.count({
        where: {
          entry_key: `CYCLE_COUNT_ADJUST:${count.id}:${count.items.find((i: any) => Number(i.inventoryId) === fixture.inventory).id}`,
        },
      }),
    ).toBe(1);
  });

  it('uses calendar expiry bands and counts distinct stocked lots across multiple bins with database pagination', async () => {
    const today = businessToday();
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: today, updated_by: fixture.actor },
      }),
    );
    const report = (
      await get('reports/inventory-visual', {
        skuId: fixture.sku,
        expiryRisk: 'EXPIRING_3_DAYS',
        limit: 1,
      }).expect(200)
    ).body.data;
    expect(report.summary.expiring3DaysCount).toBe(1);
    expect(report.summary.totalLots).toBe(3);
    expect(report.pagination.total).toBe(2);
    expect(report.items).toHaveLength(1);
    expect(report.items[0].lot.daysUntilExpiry).toBe(0);
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: {
          expiry_date: addCalendarDays(today, 7),
          updated_by: fixture.actor,
        },
      }),
    );
    const day7 = (
      await get('reports/inventory-visual', {
        skuId: fixture.sku,
        expiryRisk: 'EXPIRING_7_DAYS',
      }).expect(200)
    ).body.data;
    expect(day7.summary.expiring7DaysCount).toBe(1);
    expect(day7.summary.expiring3DaysCount).toBe(0);
    await get('reports/stock-ledger', {
      transactionType: 'RETURN',
      limit: 101,
    }).expect(400);
    await get('reports/stock-ledger-history', {
      fromDate: '2026-10-08',
      toDate: '2026-10-07',
    }).expect(400);
    await request(app.getHttpServer())
      .get('/api/reports/inventory-visual')
      .set('Authorization', `Bearer ${fixture.token}`)
      .query({ warehouseId: fixture.otherWarehouse })
      .expect(403);
  });
  it('destroys damaged returns without restoring shipment quota and rolls back every leg of a failed QC operation', async () => {
    const order = await shipped();
    const damaged = await returnBin('DAMAGED');
    const body = returnBody(order, 4);
    body.items[0].disposition = 'DAMAGED';
    body.items[0].targetLocationId = Number(damaged.id);
    const receipt = (await post('outbound/returns', body).expect(201)).body
      .data;
    const destroy = {
      warehouseId: fixture.warehouse,
      operationNo: randomUUID(),
      reason: 'Spoiled',
      items: [{ stockEntryId: receipt.items[0].receiptEntryId, quantity: 2 }],
    };
    const result = (
      await post(`outbound/returns/${body.returnNo}/destroy`, destroy).expect(
        200,
      )
    ).body.data;
    expect(result.items[0].destroyedQuantity).toBe(2);
    expect(
      (
        await post(`outbound/returns/${body.returnNo}/destroy`, destroy).expect(
          200,
        )
      ).body.data.replayed,
    ).toBe(true);
    await post(`outbound/returns/${body.returnNo}/destroy`, {
      ...destroy,
      operationNo: randomUUID(),
      items: [{ ...destroy.items[0], quantity: 3 }],
    }).expect(400);
    await post(`outbound/returns/${body.returnNo}/reverse`, {
      warehouseId: fixture.warehouse,
      operationNo: randomUUID(),
      reason: 'mistake',
    }).expect(409);
    expect(
      (await get(`outbound/orders/${order.id}/returnable-items`).expect(200))
        .body.data.items[0].remainingQuantity,
    ).toBe('6');
    const stock = await db.inventory.findFirstOrThrow({
      where: {
        location_id: damaged.id,
        sku_id: BigInt(fixture.sku),
        lot_id: BigInt(fixture.lot),
      },
    });
    expect(stock.qty_on_hand.toString()).toBe('2');
    const qcBin = await returnBin('QC');
    const pending = returnBody(order, 3);
    pending.items[0].disposition = 'QC_PENDING';
    pending.items[0].targetLocationId = Number(qcBin.id);
    const queued = (await post('outbound/returns', pending).expect(201)).body
      .data;
    await post(`outbound/returns/${pending.returnNo}/qc`, {
      warehouseId: fixture.warehouse,
      operationNo: randomUUID(),
      items: [
        {
          receiptEntryId: queued.items[0].receiptEntryId,
          quantity: 1,
          disposition: 'RESTOCK',
          targetLocationId: fixture.target,
        },
        {
          receiptEntryId: queued.items[0].receiptEntryId,
          quantity: 1,
          disposition: 'DAMAGED',
          targetLocationId: fixture.recv,
        },
      ],
    }).expect(400);
    expect(
      await db.stock_ledger.count({
        where: { reference_id: pending.returnNo },
      }),
    ).toBe(1);
    expect(
      (await get(`outbound/returns/${pending.returnNo}`).expect(200)).body.data
        .items[0].qcRemainingQuantity,
    ).toBe(3);
  });

  it('blocks releasing and picking held stock during a source count and shipping during a staging count', async () => {
    const { order, allocation } = await ready(5);
    const source = (
      await post('cycle-counts', {
        warehouseId: String(fixture.warehouse),
        locationId: String(fixture.source),
      }).expect(201)
    ).body.data;
    await post(`outbound/orders/${order.id}/release`, {}).expect(409);
    await pick(order.orderNo, allocation, 5).expect(409);
    await post(`cycle-counts/${source.id}/cancel`, {
      warehouseId: String(fixture.warehouse),
    }).expect(200);
    await pick(order.orderNo, allocation, 5).expect(201);
    await weigh(order, 5);
    const pack = (
      await post('outbound/packages', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        items: [{ allocationId: allocation.allocationId, quantity: 5 }],
      }).expect(201)
    ).body.data;
    await post(`outbound/packages/${pack.id}/confirm`, {}).expect(200);
    const staging = (
      await post('cycle-counts', {
        warehouseId: String(fixture.warehouse),
        locationId: String(fixture.staging),
      }).expect(201)
    ).body.data;
    const body = {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      stagingLocationId: fixture.staging,
      carrierName: 'Carrier',
      items: [{ skuId: fixture.sku, lotId: fixture.lot, quantity: 5 }],
    };
    await post('outbound/ship', body).expect(409);
    await post(`cycle-counts/${staging.id}/cancel`, {
      warehouseId: String(fixture.warehouse),
    }).expect(200);
    await post('outbound/ship', body).expect(201);
  });
  it('flags old unlinked receipts and blocks further intake instead of silently undercounting previous returns', async () => {
    const order = await shipped();
    const types = await db.withActor(fixture.actor, async (tx) => ({
      reference: await tx.reference_types.upsert({
        where: { code: 'CUSTOMER_RETURN' },
        update: {},
        create: {
          code: 'CUSTOMER_RETURN',
          name: 'Returns',
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
      movement: await tx.movement_types.upsert({
        where: { code: 'RETURN_IN' },
        update: {},
        create: {
          code: 'RETURN_IN',
          name: 'Return',
          direction: 'IN',
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
    }));
    const returnNo = randomUUID();
    await context.run(
      {
        actorId: fixture.actor,
        warehouseScope: {
          kind: 'selected',
          warehouseId: BigInt(fixture.warehouse),
        },
      },
      () =>
        app.get(InventoryLedgerService).recordMovement({
          entryKey: randomUUID(),
          warehouseId: BigInt(fixture.warehouse),
          locationId: BigInt(fixture.target),
          skuId: BigInt(fixture.sku),
          lotId: BigInt(fixture.lot),
          referenceTypeId: types.reference.id,
          movementTypeId: types.movement.id,
          referenceId: returnNo,
          qtyChange: '1',
          note: 'Hàng trả lại (RESTOCK): legacy reason',
        }),
    );
    const list = (
      await get('reports/stock-ledger', { transactionType: 'RETURN' }).expect(
        200,
      )
    ).body.data;
    expect(list.items[0].legacyUnlinked).toBe(true);
    expect(list.items[0].originalOrderNo).toBeNull();
    expect(
      (await get(`outbound/orders/${order.id}/returnable-items`).expect(200))
        .body.data.legacyUnlinkedCount,
    ).toBe(1);
    await post('outbound/returns', returnBody(order)).expect(409);
  });
  it('applies the delivery +2 calendar-day cutoff to real FEFO plans and requires a delivery date', async () => {
    const delivery = addCalendarDays(businessToday(), 1);
    const updateExpiry = (days: number) =>
      db.withActor(fixture.actor, (tx) =>
        tx.lots.update({
          where: { id: BigInt(fixture.lot) },
          data: {
            expiry_date: addCalendarDays(delivery, days),
            updated_by: fixture.actor,
          },
        }),
      );
    const payload = {
      warehouseId: fixture.warehouse,
      deliveryDate: delivery.toISOString(),
      items: [{ skuId: fixture.sku, quantity: 5 }],
    };
    await post('outbound/allocate', {
      warehouseId: fixture.warehouse,
      items: payload.items,
    }).expect(400);
    for (const days of [0, 1]) {
      await updateExpiry(days);
      const excluded = (await post('outbound/allocate', payload).expect(200))
        .body.data;
      expect(excluded.hasShortage).toBe(true);
      expect(excluded.items[0]).toMatchObject({
        allocatedTotal: 0,
        shortageQty: 5,
        shortageReason: 'INSUFFICIENT_SHELF_LIFE',
      });
    }
    await updateExpiry(2);
    const valid = (await post('outbound/allocate', payload).expect(200)).body
      .data;
    expect(valid.hasShortage).toBe(false);
    expect(valid.minimumExpiryDate.slice(0, 10)).toBe(
      addCalendarDays(delivery, 2).toISOString().slice(0, 10),
    );
    expect(valid.items[0].allocations[0].lotId).toBe(fixture.lot);
    const order = await create(5);
    await post('outbound/allocate', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      deliveryDate: addCalendarDays(delivery, 1).toISOString(),
    }).expect(400);
  });

  it('revalidates planned stock at reservation and preserves reservations when a retained lot becomes invalid', async () => {
    const order = await create(30);
    const plan = await allocate(order.orderNo);
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 2) },
      }),
    );
    await post('outbound/reserve', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      allocations: [{ inventoryId: fixture.inventory, quantity: 25 }],
    }).expect(409);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.toString(),
    ).toBe('0');
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: new Date('2099-01-01') },
      }),
    );
    await reserve(order.orderNo, plan);
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 2) },
      }),
    );
    await post('outbound/allocate', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
    }).expect(409);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.toString(),
    ).toBe('25');
    await post(`outbound/orders/${order.id}/release`, {}).expect(200);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.toString(),
    ).toBe('0');
  });

  it('blocks near-expiry packing and expired shipping without losing staged stock or holds', async () => {
    const { order, allocation } = await ready(5);
    await pick(order.orderNo, allocation, 5).expect(201);
    const packBody = {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      items: [{ allocationId: allocation.allocationId, quantity: 5 }],
    };
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 2) },
      }),
    );
    await post('outbound/packages', packBody).expect(409);
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: new Date('2099-01-01') },
      }),
    );
    await weigh(order, 5);
    const pack = (await post('outbound/packages', packBody).expect(201)).body
      .data;
    await post(`outbound/packages/${pack.id}/confirm`, {}).expect(200);
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), -1) },
      }),
    );
    await post('outbound/ship', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      stagingLocationId: fixture.staging,
      carrierName: 'Carrier',
      items: [{ skuId: fixture.sku, lotId: fixture.lot, quantity: 5 }],
    }).expect(409);
    const inventory = await db.inventory.findFirstOrThrow({
      where: {
        location_id: BigInt(fixture.staging),
        lot_id: BigInt(fixture.lot),
      },
    });
    expect([
      inventory.qty_on_hand.toString(),
      inventory.qty_reserved.toString(),
    ]).toEqual(['5', '5']);
    expect(
      await db.stock_ledger.count({
        where: { reference_id: order.orderNo, movement_type: { code: 'SHIP' } },
      }),
    ).toBe(0);
  });

  it('cannot bypass the saved delivery date through the direct reservation endpoint', async () => {
    const order = await create(1);
    const reference = await db.withActor(fixture.actor, (tx) =>
      tx.reference_types.upsert({
        where: { code: 'OUTBOUND' },
        update: {},
        create: {
          code: 'OUTBOUND',
          name: 'Outbound',
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
    );
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 2) },
      }),
    );
    const payload = {
      inventoryId: fixture.inventory,
      quantity: 1,
      referenceTypeId: Number(reference.id),
      referenceId: order.orderNo,
      deliveryDate: businessToday().toISOString(),
    };
    await post('inventory/reserve', payload).expect(409);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_reserved.toString(),
    ).toBe('0');
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 3) },
      }),
    );
    await post('inventory/reserve', payload).expect(201);
  });

  it('rolls back a disposal with a valid first row and an invalid second row', async () => {
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: businessToday() },
      }),
    );
    const before = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(fixture.inventory) },
    });
    const operationNo = randomUUID();
    await post(`inventory/lots/${fixture.lot}/disposals`, {
      warehouseId: fixture.warehouse,
      operationNo,
      reason: 'Invalid batch',
      items: [
        { inventoryId: fixture.inventory, quantity: 2 },
        { inventoryId: 999999999, quantity: 1 },
      ],
    }).expect(400);
    expect(
      (
        await db.inventory.findUniqueOrThrow({ where: { id: before.id } })
      ).qty_on_hand.toString(),
    ).toBe(before.qty_on_hand.toString());
    expect(
      await db.stock_ledger.count({ where: { reference_id: operationNo } }),
    ).toBe(0);
  });

  it('marks expired lots with SYSTEM audit, leaves physical balances unchanged and permits quarantine only', async () => {
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), -1) },
      }),
    );
    const before = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(fixture.inventory) },
    });
    const workers = [app.get(LotExpiryService), new LotExpiryService(db)];
    await Promise.all(workers.map((service) => service.expire()));
    const lot = await db.lots.findUniqueOrThrow({
      where: { id: BigInt(fixture.lot) },
    });
    const system = await db.users.findFirstOrThrow({
      where: { username: 'SYSTEM' },
    });
    expect(lot.status).toBe('EXPIRED');
    expect(lot.updated_by).toBe(system.id);
    const after = await db.inventory.findUniqueOrThrow({
      where: { id: before.id },
    });
    expect([
      after.qty_on_hand.toString(),
      after.qty_reserved.toString(),
    ]).toEqual([before.qty_on_hand.toString(), before.qty_reserved.toString()]);
    expect((await workers[0].expire()).updated).toBe(0);
    const movement = {
      warehouseId: fixture.warehouse,
      items: [
        {
          skuId: fixture.sku,
          lotId: fixture.lot,
          fromLocationId: fixture.source,
          toLocationId: fixture.target,
          quantity: 2,
        },
      ],
    };
    await post('transfer/requests', movement).expect(400);
    const quarantine = await returnBin('QC');
    const task = (
      await post('transfer/requests', {
        ...movement,
        items: [{ ...movement.items[0], toLocationId: Number(quarantine.id) }],
      }).expect(201)
    ).body.data;
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(200);
    await request(app.getHttpServer())
      .post('/api/internal/lot-expiry/run')
      .expect(401);
  });

  it('disposes only authorized near-expiry quantities, writes audit and ledger once, and blocks reserved stock', async () => {
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 3) },
      }),
    );
    const candidates = (
      await get('inventory/lots/disposal-candidates', {
        warehouseId: fixture.warehouse,
        pageSize: 1,
      }).expect(200)
    ).body.data;
    expect(candidates.pagination.total).toBe(3);
    const { order, allocation } = await ready(5);
    const payload = {
      warehouseId: fixture.warehouse,
      operationNo: randomUUID(),
      reason: 'Cận hạn',
      items: [{ inventoryId: fixture.inventory, quantity: 2.5 }],
    };
    await post(`inventory/lots/${fixture.lot}/disposals`, payload).expect(409);
    await post(`outbound/orders/${order.id}/release`, {}).expect(200);
    const before = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(fixture.inventory) },
    });
    const [first, second] = await Promise.all([
      post(`inventory/lots/${fixture.lot}/disposals`, payload),
      post(`inventory/lots/${fixture.lot}/disposals`, payload),
    ]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(
      [first.body.data.replayed, second.body.data.replayed].sort(),
    ).toEqual([false, true]);
    const after = await db.inventory.findUniqueOrThrow({
      where: { id: before.id },
    });
    expect(after.qty_on_hand.toString()).toBe(
      before.qty_on_hand.minus('2.5').toString(),
    );
    const entries = await db.stock_ledger.findMany({
      where: {
        warehouse_id: BigInt(fixture.warehouse),
        reference_id: payload.operationNo,
      },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0].created_by).toBe(fixture.actor);
    expect(entries[0].qty_change.toString()).toBe('-2.5');
    expect(
      (await db.lots.findUniqueOrThrow({ where: { id: BigInt(fixture.lot) } }))
        .status,
    ).toBe('ACTIVE');
    await post(`inventory/lots/${fixture.lot}/disposals`, {
      ...payload,
      reason: 'Changed',
    }).expect(409);
    await post(`inventory/lots/${fixture.lot}/disposals`, {
      ...payload,
      warehouseId: fixture.otherWarehouse,
    }).expect(403);
    // Keep the allocation variable consumed so this test also proves a real hold was created.
    expect(allocation.inventoryId).toBe(fixture.inventory);
  });
  it('uses measured 9.7 kg for paired stock reconciliation, holds, shipping and 970000 in money', async () => {
    const order = (
      await post('outbound/orders', {
        warehouseId: fixture.warehouse,
        customerName: 'Actual weight',
        shippingAddress: 'Address',
        deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
        items: [
          {
            skuId: fixture.sku,
            quantity: 10,
            uomId: fixture.uom,
            unitPrice: 100000,
          },
        ],
      }).expect(201)
    ).body.data;
    const plan = await allocate(order.orderNo);
    await reserve(order.orderNo, plan);
    await post('outbound/pick-tasks', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
    }).expect(201);
    const allocation = plan.items[0].allocations[0];
    await approvePicking(order.id);
    await pick(order.orderNo, allocation, 10).expect(201);
    await post('outbound/packages', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      items: [{ allocationId: allocation.allocationId, quantity: 10 }],
    }).expect(409);
    const measurement = await weigh(order, 9.7, 10);
    expect(measurement.lineAmount).toBe(970000);
    expect((await weigh(order, 9.7, 10)).replayed).toBe(true);
    const source = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(fixture.inventory) },
    });
    expect(source.qty_on_hand.toString()).toBe('15.3');
    const detail = (await get(`outbound/orders/${order.id}`).expect(200)).body
      .data;
    expect(Number(detail.items[0].actualQuantity)).toBe(9.7);
    expect(detail.items[0].lineAmount).toBe(970000);
    expect(detail.items[0].reservedQuantity).toBe(9.7);
    const pack = (
      await post('outbound/packages', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        items: [{ allocationId: allocation.allocationId, quantity: 9.7 }],
      }).expect(201)
    ).body.data;
    await post(`outbound/packages/${pack.id}/confirm`, {}).expect(200);
    const shipped = (
      await post('outbound/ship', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        stagingLocationId: fixture.staging,
        carrierName: 'Carrier',
        items: [{ skuId: fixture.sku, lotId: fixture.lot, quantity: 9.7 }],
      }).expect(201)
    ).body.data;
    expect(shipped.items[0].lineAmount).toBe(970000);
    const ledger = await db.stock_ledger.findMany({
      where: { reference_id: order.orderNo, movement_type: { code: 'SHIP' } },
    });
    expect(ledger.map((l) => l.qty_change.toString())).toEqual(['-9.7']);
  });

  it.each(['SHORT_SHIP', 'BACKORDER', 'SUBSTITUTION'])(
    'handles %s after picking 7 of 10 and requires separate discrepancy approval',
    async (action) => {
      const { order, allocation } = await ready();
      await pick(order.orderNo, allocation, 7).expect(201);
      if (action === 'SUBSTITUTION') await authorizeSubstitution();
      const body = {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        lineId: order.items[0].lineId,
        skuId: fixture.sku,
        action,
        missingQuantity: 3,
        requestKey: randomUUID(),
        substituteSkuId:
          action === 'SUBSTITUTION' ? fixture.substitute : undefined,
        ...(action === 'SUBSTITUTION' ? substitutionEvidence() : {}),
      };
      const result = (await post('outbound/handle-shortage', body).expect(200))
        .body.data;
      expect(result.order.items[0].pickedQuantity).toBe(7);
      expect(Number(result.order.items[0].targetQuantity)).toBe(7);
      expect(result.order.status).toBe(
        action === 'SUBSTITUTION' ? 'PICKING' : 'STAGED',
      );
      expect(
        (await post('outbound/handle-shortage', body).expect(200)).body.data
          .replayed,
      ).toBe(true);
      await post('outbound/handle-shortage', {
        ...body,
        missingQuantity: 2,
      }).expect(409);
      const source = await db.inventory.findUniqueOrThrow({
        where: { id: BigInt(fixture.inventory) },
      });
      expect(source.qty_on_hand.toNumber()).toBe(18);
      expect(source.qty_reserved.isZero()).toBe(true);
      expect(source.is_blocked).toBe(true);
      const pending = await db.stock_adjustment_requests.findUniqueOrThrow({
        where: { id: BigInt(result.adjustmentRequestIds[0]) },
      });
      expect(pending.counted_quantity.toNumber()).toBe(15);
      await reviewAdjustment(String(pending.id), fixture.token).expect(403);
      const token = await reviewer();
      await reviewAdjustment(String(pending.id), token).expect(201);
      expect(
        (await reviewAdjustment(String(pending.id), token).expect(201)).body
          .data.replayed,
      ).toBe(true);
      const adjusted = await db.inventory.findUniqueOrThrow({
        where: { id: source.id },
      });
      expect(adjusted.qty_on_hand.toNumber()).toBe(15);
      expect(adjusted.is_blocked).toBe(false);
      expect(
        await db.stock_ledger.count({
          where: { entry_key: `MANUAL_ADJUST:${pending.id}` },
        }),
      ).toBe(1);
      if (action === 'BACKORDER')
        expect(
          (await get(`outbound/orders/${result.backorderId}`).expect(200)).body
            .data.items[0].targetQuantity,
        ).toBe('3');
      if (action === 'SUBSTITUTION') {
        const added = result.order.items.find(
          (l: any) => l.skuId === fixture.substitute,
        );
        expect(Number(added.targetQuantity)).toBe(3);
        const manager = await operationUser();
        await postAs(
          manager.token,
          `operations/assignments/${order.id}/review`,
          {
            warehouseId: fixture.warehouse,
            documentType: 'OUTBOUND',
            approve: true,
          },
        ).expect(201);
        await pick(
          order.orderNo,
          {
            allocationId: added.allocations[0].id,
            inventoryId: added.allocations[0].inventoryId,
          },
          3,
        ).expect(201);
        expect(
          (await get(`outbound/orders/${order.id}`).expect(200)).body.data
            .status,
        ).toBe('STAGED');
      }
    },
  );

  it('creates independent adjustment requests, blocks stock, rejects self-review and permits rejection without ledger', async () => {
    const payload = {
      warehouseId: fixture.warehouse,
      inventoryId: fixture.inventory,
      countedQuantity: 23,
      reason: 'Damaged stock',
    };
    const pending = (await post('stock-adjustments', payload).expect(201)).body
      .data;
    await post('stock-adjustments', payload).expect(409);
    const order = await create(25);
    const plan = await allocate(order.orderNo);
    expect(plan.items[0].allocatedTotal).toBe(0);
    await reviewAdjustment(String(pending.id), fixture.token, 'reject').expect(
      403,
    );
    await reviewAdjustment(
      String(pending.id),
      await reviewer(),
      'reject',
    ).expect(201);
    const stock = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(fixture.inventory) },
    });
    expect(stock.qty_on_hand.toNumber()).toBe(25);
    expect(stock.is_blocked).toBe(false);
    expect(
      await db.stock_ledger.count({
        where: { entry_key: `MANUAL_ADJUST:${pending.id}` },
      }),
    ).toBe(0);
  });

  it('rejects duplicate opening content across renamed batches, reordered/split rows, including legacy markers', async () => {
    const first = {
      warehouseId: fixture.warehouse,
      batchCode: randomUUID(),
      items: [
        { skuId: fixture.noLot, locationId: fixture.target, quantity: 6 },
        { skuId: fixture.substitute, locationId: fixture.target, quantity: 4 },
      ],
    };
    await post('inbound/opening-stock', first).expect(201);
    const duplicate = {
      ...first,
      batchCode: randomUUID(),
      items: [
        first.items[1],
        { ...first.items[0], quantity: 2 },
        { ...first.items[0], quantity: 4 },
      ],
    };
    await post('inbound/opening-stock', duplicate).expect(409);
    const legacyCode = randomUUID();
    await context.run(
      {
        actorId: fixture.actor,
        warehouseScope: { kind: 'global', warehouseIds: [] },
      },
      () =>
        db.withActor(fixture.actor, async (tx) => {
          await tx.opening_stock_batches.create({
            data: {
              batch_code: legacyCode,
              warehouse_id: BigInt(fixture.warehouse),
              created_by: fixture.actor,
            },
          });
          const movement = await tx.movement_types.findUniqueOrThrow({
            where: { code: 'RECEIPT' },
          });
          const reference = await tx.reference_types.findUniqueOrThrow({
            where: { code: 'OPENING_STOCK' },
          });
          await app.get(InventoryLedgerService).recordMovementInTransaction(
            tx,
            {
              entryKey: randomUUID(),
              warehouseId: BigInt(fixture.warehouse),
              locationId: BigInt(fixture.recv),
              skuId: BigInt(fixture.noLot),
              lotId: null,
              movementTypeId: movement.id,
              referenceTypeId: reference.id,
              referenceId: legacyCode,
              qtyChange: '9',
            },
            { actorId: fixture.actor },
          );
        }),
    );
    await post('inbound/opening-stock', {
      warehouseId: fixture.warehouse,
      batchCode: randomUUID(),
      items: [{ skuId: fixture.noLot, locationId: fixture.recv, quantity: 9 }],
    }).expect(409);
    const stock = await db.inventory.findFirstOrThrow({
      where: {
        location_id: BigInt(fixture.target),
        sku_id: BigInt(fixture.noLot),
      },
    });
    expect(stock.qty_on_hand.toNumber()).toBe(6);
  });

  it('rejects conflicting existing lot expiry without adding physical stock', async () => {
    const lot = await db.lots.findUniqueOrThrow({
      where: { id: BigInt(fixture.lot) },
    });
    const item = {
      skuId: fixture.sku,
      locationId: fixture.recv,
      lotNo: lot.lot_no,
      expiryDate: '2098-01-01',
      quantity: 2,
    };
    await post('inbound/opening-stock', {
      warehouseId: fixture.warehouse,
      batchCode: randomUUID(),
      items: [item],
    }).expect(409);
    expect(
      await db.opening_stock_batches.count({
        where: { warehouse_id: BigInt(fixture.warehouse) },
      }),
    ).toBe(0);
  });
  it('rolls back a measured increase beyond available stock and leaves staged holds intact', async () => {
    const { order, allocation } = await ready();
    await pick(order.orderNo, allocation, 10).expect(201);
    await post('outbound/catch-weight', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      lineId: order.items[0].lineId,
      skuId: fixture.sku,
      uomId: fixture.uom,
      theoreticalQuantity: 10,
      actualWeight: 30,
    }).expect(409);
    const current = (await get(`outbound/orders/${order.id}`).expect(200)).body
      .data;
    expect(current.items[0].actualQuantity).toBeNull();
    expect(current.items[0].pickedQuantity).toBe(10);
    expect(current.items[0].reservedQuantity).toBe(10);
    expect(
      await db.outbound_weights.count({
        where: { line_id: BigInt(order.items[0].lineId) },
      }),
    ).toBe(0);
  });
  it('serializes identical opening content submitted concurrently with different batch codes', async () => {
    const body = {
      warehouseId: fixture.warehouse,
      items: [
        { skuId: fixture.noLot, locationId: fixture.target, quantity: 12 },
      ],
    };
    const results = await Promise.all([
      post('inbound/opening-stock', { ...body, batchCode: randomUUID() }),
      post('inbound/opening-stock', { ...body, batchCode: randomUUID() }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      (
        await db.inventory.findFirstOrThrow({
          where: {
            location_id: BigInt(fixture.target),
            sku_id: BigInt(fixture.noLot),
          },
        })
      ).qty_on_hand.toNumber(),
    ).toBe(12);
  });
  it('rejects approval of a stale discrepancy snapshot after an existing hold is released', async () => {
    const order = await create(5),
      plan = await allocate(order.orderNo);
    await reserve(order.orderNo, plan);
    const pending = (
      await post('stock-adjustments', {
        warehouseId: fixture.warehouse,
        inventoryId: fixture.inventory,
        countedQuantity: 24,
        reason: 'Recount',
      }).expect(201)
    ).body.data;
    await post(`outbound/orders/${order.id}/release`, {}).expect(200);
    const token = await reviewer();
    await reviewAdjustment(String(pending.id), token).expect(409);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_on_hand.toNumber(),
    ).toBe(25);
    await reviewAdjustment(String(pending.id), token, 'reject').expect(201);
  });
  it('configures BOX = 12 base units and carries 5 BOX through receipt, movement and outbound without losing entered units', async () => {
    const box = await db.withActor(fixture.actor, (tx) =>
      tx.uoms.create({
        data: {
          code: `BOX${randomUUID().slice(0, 8)}`,
          name: 'Thùng 12kg',
          uom_type: 'COUNT',
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      }),
    );
    const boxId = Number(box.id);
    const unit = { uomId: boxId, factorToBase: 12, isActive: true };
    const skuCode = `UOM-${randomUUID()}`;
    const sku = (
      await post('master-data/skus', {
        skuCode,
        name: 'Quy đổi thùng / kg',
        uomId: fixture.uom,
        units: [unit],
      }).expect(201)
    ).body.data;
    expect(sku.units).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          uomId: fixture.uom,
          isBase: true,
          factorToBase: 1,
        }),
        expect.objectContaining({
          uomId: boxId,
          isBase: false,
          factorToBase: 12,
        }),
      ]),
    );
    const update = (units: object[]) =>
      request(app.getHttpServer())
        .put(`/api/master-data/skus/${sku.id}`)
        .set('Authorization', `Bearer ${fixture.token}`)
        .send({ units });
    for (const units of [
      [unit, unit],
      [{ ...unit, factorToBase: 0 }],
      [{ ...unit, factorToBase: 0.1234567 }],
      [{ ...unit, uomId: fixture.uom }],
    ])
      await update(units).expect(400);
    await post('master-data/skus', {
      skuCode: `${skuCode}-INVALID`,
      name: 'Invalid',
      uomId: fixture.uom,
      units: [unit, unit],
    }).expect(400);
    expect(
      await db.skus.count({ where: { sku_code: `${skuCode}-INVALID` } }),
    ).toBe(0);
    const preview = (
      await post('master-data/uoms/convert', {
        skuId: sku.id,
        fromUomId: boxId,
        quantity: 5,
      }).expect(201)
    ).body.data;
    expect(preview.originalQuantity).toBe(5);
    expect(preview.convertedQuantity).toBe(60);
    const supplier = await db.withActor(fixture.actor, async (tx) => {
      const supplier = await tx.suppliers.create({
        data: {
          code: `SUP-${randomUUID().slice(0, 8)}`,
          name: 'Supplier',
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      });
      await tx.sku_suppliers.create({
        data: {
          sku_id: BigInt(sku.id),
          supplier_id: supplier.id,
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      });
      return supplier;
    });
    const receipt = (
      await post('inbound/receipts', {
        warehouseId: fixture.warehouse,
        supplierId: Number(supplier.id),
        items: [{ skuId: sku.id, uomId: boxId, expectedQuantity: 5 }],
      }).expect(201)
    ).body.data;
    await update([{ ...unit, factorToBase: 10 }]).expect(400);
    await update([{ ...unit, isActive: false }]).expect(400);
    await post('inbound/receipts/confirm', {
      warehouseId: fixture.warehouse,
      receiptId: receipt.id,
      receivedItems: [
        {
          lineId: receipt.items[0].id,
          skuId: sku.id,
          uomId: boxId,
          receivedQuantity: 5,
          locationId: fixture.recv,
        },
      ],
    }).expect(201);
    const balance = async (locationId: number) =>
      (
        await db.inventory.findFirstOrThrow({
          where: { sku_id: BigInt(sku.id), location_id: BigInt(locationId) },
        })
      ).qty_on_hand.toNumber();
    expect(await balance(fixture.recv)).toBe(60);
    const putaway = (
      await post('inbound/putaway/tasks', {
        warehouseId: fixture.warehouse,
        items: [
          {
            skuId: sku.id,
            uomId: boxId,
            quantity: 5,
            fromLocationId: fixture.recv,
            toLocationId: fixture.target,
          },
        ],
      }).expect(201)
    ).body.data;
    expect(putaway.items[0].requestedQuantity).toBe('5');
    expect(putaway.items[0].quantity).toBe('60');
    await update([{ ...unit, isActive: false }]).expect(400);
    await post(`inbound/putaway/tasks/${putaway.id}/confirm`, {}).expect(200);
    expect(await balance(fixture.recv)).toBe(0);
    expect(await balance(fixture.target)).toBe(60);
    const transfer = (
      await post('transfer/requests', {
        warehouseId: fixture.warehouse,
        items: [
          {
            skuId: sku.id,
            uomId: boxId,
            quantity: 1,
            fromLocationId: fixture.target,
            toLocationId: fixture.source,
          },
        ],
      }).expect(201)
    ).body.data;
    await post(`transfer/requests/${transfer.id}/confirm`, {}).expect(200);
    expect(await balance(fixture.target)).toBe(48);
    expect(await balance(fixture.source)).toBe(12);
    const order = (
      await post('outbound/orders', {
        warehouseId: fixture.warehouse,
        customerName: 'Unit buyer',
        shippingAddress: 'Address',
        items: [{ skuId: sku.id, uomId: boxId, quantity: 5, unitPrice: 120 }],
      }).expect(201)
    ).body.data;
    const line = await db.outbound_order_lines.findFirstOrThrow({
      where: { order_id: BigInt(order.id) },
    });
    expect(line.requested_quantity.toNumber()).toBe(5);
    expect(line.uom_id).toBe(box.id);
    expect(line.base_quantity.toNumber()).toBe(60);
    expect(line.target_quantity.toNumber()).toBe(60);
    const plan = await allocate(order.orderNo);
    expect(plan.items[0].requiredBaseQty).toBe(60);
    await reserve(order.orderNo, plan);
    const balances = await db.inventory.findMany({
      where: { sku_id: BigInt(sku.id) },
    });
    expect(
      balances.reduce((sum, row) => sum + row.qty_reserved.toNumber(), 0),
    ).toBe(60);
    await update([{ ...unit, isActive: false }]).expect(400);
    await post(`outbound/orders/${order.id}/cancel`, {}).expect(200);
    await update([{ ...unit, factorToBase: 10 }]).expect(400);
    await update([{ ...unit, isActive: false }]).expect(200);
    await post('master-data/uoms/convert', {
      skuId: sku.id,
      fromUomId: boxId,
      quantity: 5,
    }).expect(400);
    // The mapping remains for historical documents, while new transactions cannot select it.
    expect(
      (
        await get(`master-data/skus/${sku.id}`).expect(200)
      ).body.data.units.find((u: any) => u.uomId === boxId).isActive,
    ).toBe(false);
  });
  const operationUser = async (manager = true) => {
    const role = await db.user_roles.findFirstOrThrow({
      where: { user_id: fixture.actor, role: { code: { startsWith: 'R' } } },
    });
    const user = await db.withActor(fixture.actor, async (tx) => {
      const audit = { created_by: fixture.actor, updated_by: fixture.actor };
      const user = await tx.users.create({
        data: {
          ...audit,
          username: `OPS${randomUUID().slice(0, 8)}`,
          email: `${randomUUID()}@example.invalid`,
          status: 'ACTIVE',
        },
      });
      let roleId = role.role_id;
      if (!manager) {
        const staffRole = await tx.roles.create({
          data: {
            ...audit,
            code: `STAFF${randomUUID().slice(0, 8)}`,
            name: 'Operator without assignment approval',
          },
        });
        const permissions = await tx.role_permissions.findMany({
          where: {
            role_id: role.role_id,
            permission: { code: { not: 'OPERATION.APPROVE' } },
          },
        });
        await tx.role_permissions.createMany({
          data: permissions.map((permission) => ({
            ...audit,
            role_id: staffRole.id,
            permission_id: permission.permission_id,
          })),
        });
        roleId = staffRole.id;
      }
      await tx.user_roles.create({
        data: {
          ...audit,
          user_id: user.id,
          role_id: roleId,
          warehouse_id: BigInt(fixture.warehouse),
        },
      });
      return user;
    });
    return {
      id: Number(user.id),
      token: app.get(TokenService).createTokens(user.id.toString()).accessToken,
    };
  };
  const postAs = (token: string, path: string, body: object) =>
    request(app.getHttpServer())
      .post(`/api/${path}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .query({ warehouseId: fixture.warehouse })
      .send(body);
  const approvePicking = async (
    orderId: number,
    employeeId = Number(fixture.actor),
  ) => {
    const manager = await operationUser();
    const dispatcher = await operationUser();
    const path = `operations/assignments/${orderId}`;
    await postAs(dispatcher.token, path, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      assignedTo: employeeId,
    }).expect(201);
    await postAs(manager.token, `${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(201);
  };
  const pickAs = (
    token: string,
    orderNo: string,
    allocation: any,
    quantity: number,
  ) =>
    postAs(token, 'outbound/confirm-pick', {
      warehouseId: fixture.warehouse,
      orderNo,
      stagingLocationId: fixture.staging,
      requestKey: randomUUID(),
      picks: [
        {
          allocationId: allocation.allocationId,
          inventoryId: allocation.inventoryId,
          pickedQuantity: quantity,
        },
      ],
    });

  it('rejects all self-assignment and staff assignment through HTTP without changing a pick task, then permits manager assignment and independent approval', async () => {
    const order = await create(3);
    await reserve(order.orderNo, await allocate(order.orderNo));
    await post('outbound/pick-tasks', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      assignedTo: Number(fixture.actor),
    }).expect(409);
    expect(
      await db.pick_tasks.count({ where: { order_id: BigInt(order.id) } }),
    ).toBe(0);
    const task = (
      await post('outbound/pick-tasks', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
      }).expect(201)
    ).body.data;
    const employee = await operationUser(false);
    const reviewer = await operationUser();
    const path = `operations/assignments/${order.id}`;
    const readTask = () =>
      db.pick_tasks.findUniqueOrThrow({
        where: { id: BigInt(task.id) },
        select: { assigned_to: true, updated_by: true, status: true },
      });
    const before = await readTask();
    for (const [token, assignedTo] of [
      [fixture.token, Number(fixture.actor)],
      [employee.token, employee.id],
      [employee.token, reviewer.id],
    ] as const) {
      await postAs(token, path, {
        warehouseId: fixture.warehouse,
        documentType: 'OUTBOUND',
        assignedTo,
      }).expect(403);
    }
    expect(await readTask()).toEqual(before);
    expect(
      await db.operation_assignments.count({
        where: { document_type: 'OUTBOUND', document_id: BigInt(order.id) },
      }),
    ).toBe(0);
    await postAs(fixture.token, path, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      assignedTo: employee.id,
    }).expect(201);
    await post(`${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(403);
    await postAs(reviewer.token, `${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(201);
    await postAs(
      employee.token,
      `outbound/pick-tasks/${task.id}/start`,
      {},
    ).expect(200);
  });

  it('requires independent picking approval even for unassigned legacy tasks and rejects another employee', async () => {
    const order = await create(3);
    const employee = await operationUser();
    const manager = await operationUser();
    const path = `operations/assignments/${order.id}`;
    await postAs(fixture.token, path, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      assignedTo: employee.id,
    }).expect(201);
    await postAs(manager.token, `${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(409); // draft has no reserved source
    const plan = await allocate(order.orderNo);
    await reserve(order.orderNo, plan);
    const task = (
      await post('outbound/pick-tasks', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
      }).expect(201)
    ).body.data;
    await postAs(
      employee.token,
      `outbound/pick-tasks/${task.id}/start`,
      {},
    ).expect(409);
    await pickAs(
      employee.token,
      order.orderNo,
      plan.items[0].allocations[0],
      3,
    ).expect(409);
    await post(`${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(403); // creator cannot switch role to self-approve
    await postAs(employee.token, `${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(403);
    await postAs(manager.token, `${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(201);
    await post(`outbound/pick-tasks/${task.id}/start`, {}).expect(403);
    await postAs(
      employee.token,
      `outbound/pick-tasks/${task.id}/start`,
      {},
    ).expect(200);
    await pick(order.orderNo, plan.items[0].allocations[0], 3).expect(403);
    await pickAs(
      employee.token,
      order.orderNo,
      plan.items[0].allocations[0],
      3,
    ).expect(201);
    expect(
      (
        await db.inventory.findUniqueOrThrow({
          where: { id: BigInt(fixture.inventory) },
        })
      ).qty_on_hand.toNumber(),
    ).toBe(22);
    const unassigned = await create(1);
    const unassignedPlan = await allocate(unassigned.orderNo);
    await reserve(unassigned.orderNo, unassignedPlan);
    const legacy = (
      await post('outbound/pick-tasks', {
        warehouseId: fixture.warehouse,
        orderNo: unassigned.orderNo,
      }).expect(201)
    ).body.data;
    await post(`outbound/pick-tasks/${legacy.id}/start`, {}).expect(409);
    await pick(
      unassigned.orderNo,
      unassignedPlan.items[0].allocations[0],
      1,
    ).expect(409);
    await db.withActor(fixture.actor, async (tx) => {
      await tx.pick_tasks.update({
        where: { id: BigInt(legacy.id) },
        data: {
          status: 'IN_PROGRESS',
          assigned_to: fixture.actor,
          updated_by: fixture.actor,
        },
      });
      await tx.outbound_orders.update({
        where: { id: BigInt(unassigned.id) },
        data: { status: 'PICKING', updated_by: fixture.actor },
      });
    });
    await postAs(manager.token, `operations/assignments/${unassigned.id}`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      assignedTo: employee.id,
    }).expect(409); // cannot replace the worker of a legacy active pick
    await approvePicking(unassigned.id); // adopt/approve the existing worker, without rewriting stock
    await pick(
      unassigned.orderNo,
      unassignedPlan.items[0].allocations[0],
      1,
    ).expect(201);
  });

  it('requires a new approval after releasing/reallocating the source of a previously approved pick', async () => {
    const { order, task } = await ready(2);
    await post(`outbound/orders/${order.id}/release`, {}).expect(200);
    const plan = await allocate(order.orderNo);
    await reserve(order.orderNo, plan);
    const rebuilt = (
      await post('outbound/pick-tasks', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
      }).expect(201)
    ).body.data;
    expect(rebuilt.id).toBe(task.id);
    await post(`outbound/pick-tasks/${task.id}/start`, {}).expect(409);
    await pick(order.orderNo, plan.items[0].allocations[0], 2).expect(409);
    const manager = await operationUser();
    await postAs(manager.token, `operations/assignments/${order.id}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(201);
    await pick(order.orderNo, plan.items[0].allocations[0], 2).expect(201);
  });

  it('serializes two approvals for one BIN across different SKUs, holds partial picks and releases the BIN after completion', async () => {
    const first = await create(3);
    const second = await create(4, fixture.noLot);
    const plans = [
      await allocate(first.orderNo),
      await allocate(second.orderNo),
    ];
    await reserve(first.orderNo, plans[0]);
    await reserve(second.orderNo, plans[1]);
    const employees = [await operationUser(), await operationUser()];
    const managers = [await operationUser(), await operationUser()];
    const orders = [first, second];
    for (const [i, order] of orders.entries()) {
      await post('outbound/pick-tasks', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
      }).expect(201);
      await postAs(fixture.token, `operations/assignments/${order.id}`, {
        warehouseId: fixture.warehouse,
        documentType: 'OUTBOUND',
        assignedTo: employees[i].id,
      }).expect(201);
    }
    const results = await Promise.all(
      orders.map((order, i) =>
        postAs(managers[i].token, `operations/assignments/${order.id}/review`, {
          warehouseId: fixture.warehouse,
          documentType: 'OUTBOUND',
          approve: true,
        }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const win = results.findIndex((r) => r.status === 201),
      lose = 1 - win;
    expect(results[lose].body.message).toContain(orders[win].orderNo);
    const details = await request(app.getHttpServer())
      .get(`/api/operations/assignments/${orders[lose].id}`)
      .set('Authorization', `Bearer ${employees[lose].token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .query({ warehouseId: fixture.warehouse, documentType: 'OUTBOUND' })
      .expect(200);
    expect(details.body.data.pickingConflicts[0].locationId).toBe(
      fixture.source,
    );
    await pickAs(
      employees[win].token,
      orders[win].orderNo,
      plans[win].items[0].allocations[0],
      1,
    ).expect(201);
    await postAs(
      managers[lose].token,
      `operations/assignments/${orders[lose].id}/review`,
      {
        warehouseId: fixture.warehouse,
        documentType: 'OUTBOUND',
        approve: true,
      },
    ).expect(409);
    await postAs(
      managers[win].token,
      `operations/assignments/${orders[win].id}`,
      {
        warehouseId: fixture.warehouse,
        documentType: 'OUTBOUND',
        assignedTo: employees[lose].id,
      },
    ).expect(409);
    await pickAs(
      employees[lose].token,
      orders[win].orderNo,
      plans[win].items[0].allocations[0],
      1,
    ).expect(403);
    await pickAs(
      employees[win].token,
      orders[win].orderNo,
      plans[win].items[0].allocations[0],
      (win === 0 ? 3 : 4) - 1,
    ).expect(201);
    await postAs(
      managers[lose].token,
      `operations/assignments/${orders[lose].id}/review`,
      {
        warehouseId: fixture.warehouse,
        documentType: 'OUTBOUND',
        approve: true,
      },
    ).expect(201);
    await pickAs(
      employees[lose].token,
      orders[lose].orderNo,
      plans[lose].items[0].allocations[0],
      lose === 0 ? 3 : 4,
    ).expect(201);
  });

  it('allows picking approval at another BIN and releases an approved BIN when reservations are cancelled', async () => {
    const move = (
      await post('transfer/requests', {
        warehouseId: fixture.warehouse,
        items: [
          {
            skuId: fixture.noLot,
            fromLocationId: fixture.source,
            toLocationId: fixture.target,
            quantity: 15,
          },
        ],
      }).expect(201)
    ).body.data;
    await post(`transfer/requests/${move.id}/confirm`, {}).expect(200);
    const first = await create(3),
      second = await create(4, fixture.noLot),
      queued = await create(2);
    for (const order of [first, second, queued])
      await reserve(order.orderNo, await allocate(order.orderNo));
    await approvePicking(first.id);
    await approvePicking(second.id);
    const employee = await operationUser(),
      manager = await operationUser();
    await postAs(fixture.token, `operations/assignments/${queued.id}`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      assignedTo: employee.id,
    }).expect(201);
    await postAs(manager.token, `operations/assignments/${queued.id}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(409);
    await post(`outbound/orders/${first.id}/cancel`, {}).expect(200);
    await postAs(manager.token, `operations/assignments/${queued.id}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(201);
    expect(
      (
        await db.operation_assignments.findFirstOrThrow({
          where: { document_type: 'OUTBOUND', document_id: BigInt(second.id) },
        })
      ).status,
    ).toBe('APPROVED');
  });
  it('persists 0–365 day product choices, defaults omitted/blank products to two, and applies zero to lot selection', async () => {
    const delivery = addCalendarDays(businessToday(), 1);
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: delivery },
      }),
    );
    const base = {
      warehouseId: fixture.warehouse,
      customerName: 'Customer shelf-life range',
      shippingAddress: 'Demo address',
      deliveryDate: delivery.toISOString(),
      minimumShelfLifeDays: 7,
    };
    const createWith = async (days: unknown) =>
      (
        await post('outbound/orders', {
          ...base,
          items: [
            {
              skuId: fixture.sku,
              quantity: '1',
              ...(days === undefined ? {} : { minimumShelfLifeDays: days }),
            },
          ],
        }).expect(201)
      ).body.data;
    const zero = await createWith(0);
    expect(zero.items[0].minimumShelfLifeDays).toBe(0);
    expect((await allocate(zero.orderNo)).items[0].allocations).toHaveLength(1);
    for (const days of [undefined, '', ' ']) {
      const order = await createWith(days);
      expect(order.items[0].minimumShelfLifeDays).toBe(2);
      expect((await allocate(order.orderNo)).items[0].allocations).toHaveLength(
        0,
      );
    }
    expect((await createWith(365)).items[0].minimumShelfLifeDays).toBe(365);
    for (const days of [-1, 366, 1.5])
      await post('outbound/orders', {
        ...base,
        items: [
          { skuId: fixture.sku, quantity: '1', minimumShelfLifeDays: days },
        ],
      }).expect(400);
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 30) },
      }),
    );
  });
  const transferBody = (target = fixture.target, quantity = 3) => ({
    warehouseId: fixture.warehouse,
    items: [
      {
        skuId: fixture.sku,
        lotId: fixture.lot,
        fromLocationId: fixture.source,
        toLocationId: target,
        quantity,
      },
    ],
  });

  it('persists per-product shelf life and applies it to plans and direct reservation', async () => {
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 4) },
      }),
    );
    const body = {
      warehouseId: fixture.warehouse,
      customerName: 'Shelf life',
      shippingAddress: 'Address',
      deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
      minimumShelfLifeDays: 5,
      items: [{ skuId: fixture.sku, quantity: 10, minimumShelfLifeDays: 5 }],
    };
    const order = (await post('outbound/orders', body).expect(201)).body.data;
    expect(order.shelfLifePolicy.minimumShelfLifeDays).toBe(5);
    const result = await allocate(order.orderNo);
    expect(result.items[0].allocations).toHaveLength(0);
    const relaxed = await create(10);
    expect((await allocate(relaxed.orderNo)).items[0].allocations).toHaveLength(
      1,
    );
    const reference = await db.reference_types.findUniqueOrThrow({
      where: { code: 'OUTBOUND' },
    });
    await post('inventory/reserve', {
      inventoryId: fixture.inventory,
      quantity: 1,
      referenceTypeId: Number(reference.id),
      referenceId: order.orderNo,
      deliveryDate: businessToday().toISOString(),
    }).expect(409);
    await post('outbound/orders', { ...body, minimumShelfLifeDays: -1 }).expect(
      400,
    );
    await db.withActor(fixture.actor, (tx) =>
      tx.lots.update({
        where: { id: BigInt(fixture.lot) },
        data: { expiry_date: addCalendarDays(businessToday(), 6) },
      }),
    );
    expect((await allocate(order.orderNo)).items[0].allocations).toHaveLength(
      1,
    );
  });

  it('enforces assignment approval, staff ownership, independent review and reapproval after edit', async () => {
    const task = (await post('transfer/requests', transferBody()).expect(201))
      .body.data;
    const employee = await operationUser();
    const manager = await operationUser();
    const path = `operations/assignments/${task.id}`;
    const body = {
      warehouseId: fixture.warehouse,
      documentType: 'TRANSFER',
      assignedTo: employee.id,
    };
    await postAs(fixture.token, path, body).expect(201);
    await postAs(
      employee.token,
      `transfer/requests/${task.id}/confirm`,
      {},
    ).expect(409);
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(403);
    await postAs(employee.token, `${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'TRANSFER',
      approve: true,
    }).expect(403);
    await post(`${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'TRANSFER',
      approve: true,
    }).expect(403); // document creator, even with manager permissions
    await postAs(manager.token, `${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'TRANSFER',
      approve: true,
    }).expect(201);
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(403);
    await request(app.getHttpServer())
      .patch(`/api/transfer/requests/${task.id}`)
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.warehouse))
      .send(transferBody())
      .expect(200);
    await postAs(
      employee.token,
      `transfer/requests/${task.id}/confirm`,
      {},
    ).expect(409);
    await postAs(manager.token, `${path}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'TRANSFER',
      approve: true,
    }).expect(201);
    await postAs(
      employee.token,
      `transfer/requests/${task.id}/confirm`,
      {},
    ).expect(200);
    expect(
      await db.stock_ledger.count({ where: { reference_id: task.taskNo } }),
    ).toBe(2);
    const assignment = await db.operation_assignments.findUniqueOrThrow({
      where: {
        document_type_document_id: {
          document_type: 'TRANSFER',
          document_id: BigInt(task.id),
        },
      },
    });
    expect(Number(assignment.approved_by)).toBe(manager.id);
  });

  it('hands an approved picking assignment to a separate shipping employee without losing stock controls', async () => {
    const picker = await operationUser();
    const manager = await operationUser();
    const shipping = await operationUser();
    const order = await create(3);
    const plan = await allocate(order.orderNo);
    await reserve(order.orderNo, plan);
    const assignmentPath = `operations/assignments/${order.id}`;
    await postAs(fixture.token, assignmentPath, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      assignedTo: picker.id,
    }).expect(201);
    await postAs(manager.token, `${assignmentPath}/review`, {
      warehouseId: fixture.warehouse,
      documentType: 'OUTBOUND',
      approve: true,
    }).expect(201);
    await post('outbound/pick-tasks', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      assignedTo: picker.id,
    }).expect(201);
    const allocation = plan.items[0].allocations[0];
    await postAs(picker.token, 'outbound/confirm-pick', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      stagingLocationId: fixture.staging,
      requestKey: randomUUID(),
      picks: [
        {
          allocationId: allocation.allocationId,
          inventoryId: allocation.inventoryId,
          pickedQuantity: 3,
        },
      ],
    }).expect(201);
    await postAs(picker.token, 'outbound/catch-weight', {
      warehouseId: fixture.warehouse,
      orderNo: order.orderNo,
      lineId: order.items[0].lineId,
      skuId: fixture.sku,
      uomId: fixture.uom,
      theoreticalQuantity: 3,
      actualWeight: 3,
    }).expect(200);
    const pack = (
      await postAs(picker.token, 'outbound/packages', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        label: 'Assigned carton',
        items: [{ allocationId: allocation.allocationId, quantity: 3 }],
      }).expect(201)
    ).body.data;
    await postAs(
      picker.token,
      `outbound/packages/${pack.id}/confirm`,
      {},
    ).expect(200);
    const shipped = (
      await postAs(shipping.token, 'outbound/ship', {
        warehouseId: fixture.warehouse,
        orderNo: order.orderNo,
        stagingLocationId: fixture.staging,
        carrierName: 'Demo carrier',
        items: [{ skuId: fixture.sku, lotId: fixture.lot, quantity: 3 }],
      }).expect(201)
    ).body.data;
    expect(shipped.status).toBe('SHIPPED');
  });

  it('rejects two distinct employees racing to reserve the last stock without overbooking', async () => {
    const employee = await operationUser();
    const one = await create(20),
      two = await create(20);
    const first = await allocate(one.orderNo),
      second = await allocate(two.orderNo);
    const body = (orderNo: string, plan: any) => ({
      warehouseId: fixture.warehouse,
      orderNo,
      allocations: plan.items.flatMap((line: any) =>
        line.allocations.map((a: any) => ({
          inventoryId: a.inventoryId,
          quantity: a.allocatedQuantity,
        })),
      ),
    });
    const responses = await Promise.all([
      post('outbound/reserve', body(one.orderNo, first)),
      postAs(employee.token, 'outbound/reserve', body(two.orderNo, second)),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    const stock = await db.inventory.findUniqueOrThrow({
      where: { id: BigInt(fixture.inventory) },
    });
    expect(stock.qty_reserved.toNumber()).toBe(20);
    expect(stock.qty_available.toNumber()).toBe(5);
  });

  it('blocks over-capacity imports and storage-disabled bins before any stock or ledger changes', async () => {
    await db.withActor(fixture.actor, (tx) =>
      tx.locations.update({
        where: { id: BigInt(fixture.recv) },
        data: { max_weight: 12 },
      }),
    );
    const before = await db.stock_ledger.count({
      where: { warehouse_id: BigInt(fixture.warehouse) },
    });
    await post('inbound/opening-stock', {
      warehouseId: fixture.warehouse,
      batchCode: randomUUID(),
      items: [{ skuId: fixture.noLot, locationId: fixture.recv, quantity: 3 }],
    }).expect(400);
    expect(
      await db.stock_ledger.count({
        where: { warehouse_id: BigInt(fixture.warehouse) },
      }),
    ).toBe(before);
    await db.withActor(fixture.actor, (tx) =>
      tx.locations.update({
        where: { id: BigInt(fixture.target) },
        data: { can_store: false },
      }),
    );
    await post('inbound/opening-stock', {
      warehouseId: fixture.warehouse,
      batchCode: randomUUID(),
      items: [
        { skuId: fixture.noLot, locationId: fixture.target, quantity: 1 },
      ],
    }).expect(400);
    await post('transfer/requests', transferBody()).expect(400);
  });

  it('enforces volume with all SKUs sharing the bin and rejects unknown dimensions', async () => {
    await db.withActor(fixture.actor, async (tx) => {
      await tx.locations.update({
        where: { id: BigInt(fixture.target) },
        data: { max_volume: 1 },
      });
      await tx.skus.update({
        where: { id: BigInt(fixture.sku) },
        data: { volume_per_base_unit: 0.2 },
      });
    });
    const task = (
      await post('transfer/requests', transferBody(fixture.target, 6)).expect(
        201,
      )
    ).body.data;
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(400);
    expect(
      await db.stock_ledger.count({ where: { reference_id: task.taskNo } }),
    ).toBe(0);
    await post('inbound/opening-stock', {
      warehouseId: fixture.warehouse,
      batchCode: randomUUID(),
      items: [
        { skuId: fixture.noLot, locationId: fixture.target, quantity: 1 },
      ],
    }).expect(400);
  });

  it('blocks putaway-disabled targets, preserves non-pickable stock and allows isolation in NEAR_EXPIRY/EXPIRED bins', async () => {
    await db.withActor(fixture.actor, (tx) =>
      tx.locations.update({
        where: { id: BigInt(fixture.target) },
        data: { can_putaway: false },
      }),
    );
    await post('transfer/requests', transferBody()).expect(400);
    await db.withActor(fixture.actor, (tx) =>
      tx.locations.update({
        where: { id: BigInt(fixture.target) },
        data: { can_putaway: true, purpose: 'NEAR_EXPIRY', is_pickable: false },
      }),
    );
    const task = (await post('transfer/requests', transferBody()).expect(201))
      .body.data;
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(200);
    const order = await create(25);
    const plan = await allocate(order.orderNo);
    expect(
      plan.items[0].allocations.every(
        (a: any) => a.inventoryId === fixture.inventory,
      ),
    ).toBe(true);
    const expiredBin = await returnBin('EXPIRED');
    const expiredLot = await db.lots.findFirstOrThrow({
      where: {
        sku_id: BigInt(fixture.sku),
        expiry_date: { lt: businessToday() },
      },
    });
    const isolate = (
      await post('transfer/requests', {
        ...transferBody(Number(expiredBin.id), 2),
        items: [
          {
            ...transferBody(Number(expiredBin.id), 2).items[0],
            lotId: Number(expiredLot.id),
          },
        ],
      }).expect(201)
    ).body.data;
    await post(`transfer/requests/${isolate.id}/confirm`, {}).expect(200);
    expect(
      (
        await db.inventory.findFirstOrThrow({
          where: { location_id: expiredBin.id, lot_id: expiredLot.id },
        })
      ).qty_on_hand.toString(),
    ).toBe('2');
  });

  it('blocks warehouse deactivation for empty stock but an unfinished order', async () => {
    await db.withActor(fixture.actor, async (tx) => {
      const role = await tx.user_roles.findFirstOrThrow({
        where: { user_id: fixture.actor },
      });
      await tx.user_roles.create({
        data: {
          user_id: fixture.actor,
          role_id: role.role_id,
          warehouse_id: BigInt(fixture.otherWarehouse),
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      });
    });
    await request(app.getHttpServer())
      .post('/api/outbound/orders')
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.otherWarehouse))
      .send({
        warehouseId: fixture.otherWarehouse,
        customerName: 'Empty warehouse order',
        shippingAddress: 'A',
        deliveryDate: addCalendarDays(businessToday(), 1).toISOString(),
        items: [{ skuId: fixture.noLot, quantity: 1 }],
      })
      .expect(201);
    await request(app.getHttpServer())
      .delete(`/api/master-data/warehouses/${fixture.otherWarehouse}`)
      .set('Authorization', `Bearer ${fixture.token}`)
      .set('X-Warehouse-Id', String(fixture.otherWarehouse))
      .expect(400);
    expect(
      (
        await db.warehouses.findUniqueOrThrow({
          where: { id: BigInt(fixture.otherWarehouse) },
        })
      ).status,
    ).toBe('ACTIVE');
  });

  it('requires permissions in both warehouses and writes atomic paired ledger for inter-warehouse transfer', async () => {
    const target = await db.withActor(fixture.actor, async (tx) => {
      const audit = { created_by: fixture.actor, updated_by: fixture.actor };
      let parent: bigint | null = null;
      for (const type of ['ZONE', 'AISLE', 'RACK', 'BIN']) {
        const node = await tx.locations.create({
          data: {
            ...audit,
            warehouse_id: BigInt(fixture.otherWarehouse),
            location_type: type,
            parent_id: parent,
            code: type,
            purpose: 'STORAGE',
          },
        });
        parent = node.id;
      }
      return parent!;
    });
    const body = {
      ...transferBody(Number(target)),
      destinationWarehouseId: fixture.otherWarehouse,
    };
    await post('transfer/requests', body).expect(403);
    await db.withActor(fixture.actor, async (tx) => {
      const role = await tx.user_roles.findFirstOrThrow({
        where: { user_id: fixture.actor },
      });
      await tx.user_roles.create({
        data: {
          user_id: fixture.actor,
          role_id: role.role_id,
          warehouse_id: BigInt(fixture.otherWarehouse),
          created_by: fixture.actor,
          updated_by: fixture.actor,
        },
      });
    });
    const task = (await post('transfer/requests', body).expect(201)).body.data;
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(200);
    const ledger = await db.stock_ledger.findMany({
      where: { reference_id: task.taskNo },
      orderBy: { qty_change: 'asc' },
    });
    expect(
      ledger.map((r) => [Number(r.warehouse_id), r.qty_change.toString()]),
    ).toEqual([
      [fixture.warehouse, '-3'],
      [fixture.otherWarehouse, '3'],
    ]);
    expect(ledger[0].transaction_group_id).toBe(ledger[1].transaction_group_id);
    expect(
      (
        await db.inventory.findFirstOrThrow({
          where: { location_id: target, lot_id: BigInt(fixture.lot) },
        })
      ).qty_on_hand.toString(),
    ).toBe('3');
    await post(`transfer/requests/${task.id}/confirm`, {}).expect(200);
    expect(
      await db.stock_ledger.count({ where: { reference_id: task.taskNo } }),
    ).toBe(2);
  });
});
