import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { ProtectGuard } from '../../../common/protect/protect.guard';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { MovementTasksService } from '../operations/movement-tasks.service';
import { InboundController } from './inbound.controller';
import { InboundService } from './inbound.service';
import { OpeningStockPreviewService } from './opening-stock-preview.service';

describe('Inbound HTTP warehouse/permission contract', () => {
  let app: INestApplication;
  let passport: jest.SpyInstance;
  let permissions: string[];
  let status: string;
  const tx = {
    $queryRaw: jest.fn(),
    receipts: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeAll(async () => {
    const prisma = { ...tx, withActor: (_actor, operation) => operation(tx) };
    const service = new InboundService(
      prisma as unknown as PrismaService,
      {} as any,
      {} as any,
    );
    const module = await Test.createTestingModule({
      controllers: [InboundController],
      providers: [
        { provide: InboundService, useValue: service },
        { provide: OpeningStockPreviewService, useValue: {} },
        { provide: MovementTasksService, useValue: {} },
      ],
    }).compile();
    passport = jest
      .spyOn(Object.getPrototypeOf(ProtectGuard.prototype), 'canActivate')
      .mockResolvedValue(true);
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.use((req, _res, next) => {
      req.user = {
        id: 9n,
        user_roles: [
          {
            warehouse_id: 2n,
            role: {
              code: 'CUSTOM',
              role_permissions: permissions.map((code) => ({
                permission: { code },
              })),
            },
          },
        ],
      };
      next();
    });
    app.useGlobalGuards(
      new ProtectGuard(app.get(Reflector), prisma as unknown as PrismaService),
    );
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });
  beforeEach(() => {
    permissions = ['INBOUND.CREATE'];
    status = 'DRAFT';
    tx.receipts.findMany.mockResolvedValue([]);
    tx.receipts.findUnique.mockImplementation(async () => ({
      id: 12n,
      warehouse_id: 2n,
      status,
    }));
    tx.receipts.update.mockImplementation(async ({ data }) => {
      status = data.status;
      return {};
    });
    jest.clearAllMocks();
  });
  afterAll(async () => {
    await app?.close();
    passport?.mockRestore();
  });

  it('passes the header-only filter through Express 5 and the controller to the service', async () => {
    await request(app.getHttpServer())
      .get('/api/inbound/receipts')
      .set('X-Warehouse-Id', '2')
      .expect(200);
    expect(tx.receipts.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { warehouse_id: 2n } }),
    );
  });

  it('persists cancellation then responds 409 to another cancellation', async () => {
    const endpoint = '/api/inbound/receipts/cancel';
    const first = await request(app.getHttpServer())
      .post(endpoint)
      .set('X-Warehouse-Id', '2')
      .send({ receiptId: 12, warehouseId: 2 })
      .expect(201);
    expect(first.body.data.status).toBe('CANCELLED');
    await request(app.getHttpServer())
      .post(endpoint)
      .set('X-Warehouse-Id', '2')
      .send({ receiptId: 12, warehouseId: 2 })
      .expect(409);
    expect(tx.receipts.update).toHaveBeenCalledTimes(1);
  });

  it('rejects missing CREATE and conflicting header/body warehouses with 403 before writes', async () => {
    permissions = ['INBOUND.RECEIVE'];
    await request(app.getHttpServer())
      .post('/api/inbound/receipts/cancel')
      .set('X-Warehouse-Id', '2')
      .send({ receiptId: 12, warehouseId: 2 })
      .expect(403);
    permissions = ['INBOUND.CREATE'];
    await request(app.getHttpServer())
      .post('/api/inbound/receipts/cancel')
      .set('X-Warehouse-Id', '1')
      .send({ receiptId: 12, warehouseId: 2 })
      .expect(403);
    expect(tx.receipts.update).not.toHaveBeenCalled();
  });

  it('rejects an invalid cancel body with 400 and confirmation without RECEIVE with 403', async () => {
    await request(app.getHttpServer())
      .post('/api/inbound/receipts/cancel')
      .set('X-Warehouse-Id', '2')
      .send({ receiptId: 0, warehouseId: 2 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/inbound/receipts/confirm')
      .set('X-Warehouse-Id', '2')
      .send({ receiptId: 12, warehouseId: 2, receivedItems: [] })
      .expect(403);
    expect(tx.receipts.update).not.toHaveBeenCalled();
  });
});
