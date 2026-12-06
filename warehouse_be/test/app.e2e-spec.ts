import { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';
import { ProtectGuard } from '../src/common/protect/protect.guard';
import { PrismaService } from '../src/modules/modules-system/prisma/prisma.service';
import { TokenService } from '../src/modules/modules-system/token/token.service';

describe('BE-03 audit context (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let actorA: { id: bigint; accessToken: string };
  let actorB: { id: bigint; accessToken: string };
  let systemActorId: bigint;
  let warehouseId: bigint;
  let inventoryId: bigint;
  let referenceTypeId: bigint;
  const actorIds: bigint[] = [];
  const testPrefix = `BE03E2E${Date.now().toString(36).toUpperCase()}`;

  const createTestActor = async (suffix: string) => {
    const user = await prisma.withActor(systemActorId, async (tx) => {
      const created = await tx.users.create({
        data: {
          username: `${testPrefix}_${suffix}`,
          email: `${testPrefix.toLowerCase()}-${suffix}@example.invalid`,
          full_name: `BE-03 e2e ${suffix}`,
          status: 'ACTIVE',
          created_by: systemActorId,
          updated_by: systemActorId,
        },
      });
      actorIds.push(created.id);
      const adminRole = await tx.roles.findUniqueOrThrow({
        where: { code: 'ADMIN' },
        select: { id: true },
      });
      await tx.user_roles.create({
        data: {
          user_id: created.id,
          role_id: adminRole.id,
          warehouse_id: warehouseId,
          created_by: systemActorId,
          updated_by: systemActorId,
        },
      });
      return created;
    });
    return {
      id: user.id,
      accessToken: app
        .get(TokenService)
        .createTokens(user.id.toString(), user.token_version).accessToken,
    };
  };

  beforeAll(async () => {
    Object.defineProperty(BigInt.prototype, 'toJSON', {
      configurable: true,
      value: function (this: bigint) {
        const intValue = Number(this);
        return Number.isSafeInteger(intValue) ? intValue : this.toString();
      },
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    prisma = app.get(PrismaService);
    app.useGlobalGuards(new ProtectGuard(app.get(Reflector), prisma));
    await app.init();

    const systemActor = await prisma.users.findFirstOrThrow({
      where: {
        username: { equals: 'SYSTEM', mode: 'insensitive' },
        status: 'INACTIVE',
        password_hash: null,
        is_deleted: false,
      },
      select: { id: true },
    });
    systemActorId = systemActor.id;
    const warehouse = await prisma.warehouses.findUniqueOrThrow({
      where: { code: 'WH01' },
      select: { id: true },
    });
    warehouseId = warehouse.id;
    const inventory = await prisma.inventory.findFirstOrThrow({
      where: { warehouse_id: warehouseId },
      select: { id: true },
    });
    inventoryId = inventory.id;
    const referenceType = await prisma.reference_types.findUniqueOrThrow({
      where: { code: 'SO' },
      select: { id: true },
    });
    referenceTypeId = referenceType.id;

    actorA = await createTestActor('A');
    actorB = await createTestActor('B');
  });

  afterAll(async () => {
    try {
      if (prisma) {
        await prisma.categories.deleteMany({
          where: { code: { startsWith: testPrefix } },
        });
        if (actorIds.length > 0) {
          await prisma.user_roles.deleteMany({
            where: { user_id: { in: actorIds } },
          });
          await prisma.users.deleteMany({
            where: { id: { in: actorIds } },
          });
        }
      }
    } finally {
      await app?.close();
    }
  });

  it('requires authentication on protected master-data routes', async () => {
    await request(app.getHttpServer())
      .get('/api/master-data/categories')
      .expect(401);
  });

  it('isolates concurrent HTTP actors and preserves the original creator', async () => {
    const codeA = `${testPrefix}A`;
    const codeB = `${testPrefix}B`;
    const [responseA] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/master-data/categories')
        .set('Authorization', `Bearer ${actorA.accessToken}`)
        .send({ code: codeA, name: 'Actor A category' })
        .expect(201),
      request(app.getHttpServer())
        .post('/api/master-data/categories')
        .set('Authorization', `Bearer ${actorB.accessToken}`)
        .send({ code: codeB, name: 'Actor B category' })
        .expect(201),
    ]);

    const categoryAId = BigInt(responseA.body.data.id);
    await request(app.getHttpServer())
      .put(`/api/master-data/categories/${categoryAId.toString()}`)
      .set('Authorization', `Bearer ${actorB.accessToken}`)
      .send({ name: 'Updated by actor B' })
      .expect(200);

    const [categoryA, categoryB] = await Promise.all([
      prisma.categories.findUniqueOrThrow({ where: { id: categoryAId } }),
      prisma.categories.findUniqueOrThrow({
        where: { code: codeB },
      }),
    ]);
    expect(categoryA.created_by).toBe(actorA.id);
    expect(categoryA.updated_by).toBe(actorB.id);
    expect(categoryB.created_by).toBe(actorB.id);
    expect(categoryB.updated_by).toBe(actorB.id);
  });

  it('limits inventory and warehouse requests to the assigned warehouse', async () => {
    const warehouseResponse = await request(app.getHttpServer())
      .get('/api/master-data/warehouses')
      .set('Authorization', `Bearer ${actorA.accessToken}`)
      .expect(200);
    expect(
      warehouseResponse.body.data.map((warehouse) => String(warehouse.id)),
    ).toContain(warehouseId.toString());
    expect(
      warehouseResponse.body.data.every(
        (warehouse) => String(warehouse.id) === warehouseId.toString(),
      ),
    ).toBe(true);

    await request(app.getHttpServer())
      .get('/api/inventory')
      .set('Authorization', `Bearer ${actorA.accessToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/inventory')
      .query({ warehouseId: '999999999' })
      .set('Authorization', `Bearer ${actorA.accessToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/inventory')
      .query({ warehouseId: warehouseId.toString() })
      .set('Authorization', `Bearer ${actorA.accessToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/master-data/warehouses/999999999')
      .set('Authorization', `Bearer ${actorA.accessToken}`)
      .expect(403);
  });

  it('rolls back rejected reservations and keeps the stock ledger immutable', async () => {
    const inventoryBefore = await prisma.inventory.findUniqueOrThrow({
      where: { id: inventoryId },
      select: {
        qty_reserved: true,
        version: true,
      },
    });
    const referenceId = `${testPrefix}-ROLLBACK`;
    const reservationCountBefore = await prisma.inventory_reservations.count({
      where: { reference_id: referenceId },
    });

    await request(app.getHttpServer())
      .post('/api/inventory/reserve')
      .set('Authorization', `Bearer ${actorA.accessToken}`)
      .send({
        inventoryId: Number(inventoryId),
        quantity: 1_000_000,
        referenceTypeId: Number(referenceTypeId),
        referenceId,
      })
      .expect(400);

    const [inventoryAfter, reservationCountAfter] = await Promise.all([
      prisma.inventory.findUniqueOrThrow({
        where: { id: inventoryId },
        select: { qty_reserved: true, version: true },
      }),
      prisma.inventory_reservations.count({
        where: { reference_id: referenceId },
      }),
    ]);
    expect(inventoryAfter.qty_reserved).toEqual(inventoryBefore.qty_reserved);
    expect(inventoryAfter.version).toBe(inventoryBefore.version);
    expect(reservationCountAfter).toBe(reservationCountBefore);

    const ledgerEntry = await prisma.stock_ledger.findFirstOrThrow({
      select: { id: true, reference_id: true },
    });
    await expect(
      prisma.withActor(actorA.id, (tx) =>
        tx.stock_ledger.update({
          where: { id: ledgerEntry.id },
          data: { reference_id: `${testPrefix}-MUTATED` },
        }),
      ),
    ).rejects.toThrow();
    const unchangedLedgerEntry = await prisma.stock_ledger.findUniqueOrThrow({
      where: { id: ledgerEntry.id },
      select: { reference_id: true },
    });
    expect(unchangedLedgerEntry.reference_id).toBe(ledgerEntry.reference_id);
  });
});
