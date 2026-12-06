import { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { ProtectGuard } from '../src/common/protect/protect.guard';
import { PrismaService } from '../src/modules/modules-system/prisma/prisma.service';
import { TokenService } from '../src/modules/modules-system/token/token.service';
import { AuditLogService } from '../src/modules/modules-system/audit-log/audit-log.service';
import { QueryAuditLogDto } from '../src/modules/modules-system/audit-log/dto/query-audit-log.dto';

describe('Audit workflows (HTTP + PostgreSQL)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let service: AuditLogService;
  let actor: bigint;
  let token: string;
  let noPermissionToken: string;
  beforeAll(async () => {
    const raw = process.env.TEST_DATABASE_URL;
    const url = new URL(raw || 'http://invalid');
    if (
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      !url.pathname.endsWith('_test') ||
      raw !== process.env.DATABASE_URL
    )
      throw new Error('Dedicated local TEST_DATABASE_URL required');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    db = app.get(PrismaService);
    service = app.get(AuditLogService);
    app.useGlobalGuards(new ProtectGuard(app.get(Reflector), db));
    await app.init();
    const system = await db.users.findFirstOrThrow({
      where: { username: 'SYSTEM' },
    });
    const prefix = randomUUID();
    const users = await db.withActor(system.id, async (tx) => {
      const audit = { created_by: system.id, updated_by: system.id };
      const reader = await tx.users.create({
        data: {
          ...audit,
          email: prefix + '@example.invalid',
          status: 'ACTIVE',
        },
      });
      const denied = await tx.users.create({
        data: {
          ...audit,
          email: prefix + '-denied@example.invalid',
          status: 'ACTIVE',
        },
      });
      const role = await tx.roles.create({
        data: {
          ...audit,
          code: 'AUDIT-' + prefix,
          name: 'Audit fixture reader',
        },
      });
      const permission = await tx.permissions.findUniqueOrThrow({
        where: { code: 'AUDIT_LOG.READ' },
      });
      await tx.role_permissions.create({
        data: { ...audit, role_id: role.id, permission_id: permission.id },
      });
      await tx.user_roles.create({
        data: { ...audit, user_id: reader.id, role_id: role.id },
      });
      return { reader, denied };
    });
    actor = users.reader.id;
    token = app.get(TokenService).createTokens(String(actor)).accessToken;
    noPermissionToken = app
      .get(TokenService)
      .createTokens(String(users.denied.id)).accessToken;
    await db.audit_logs.createMany({
      data: [200, 201, 400, 500].map((status) => ({
        user_id: actor,
        method: 'POST',
        action: 'Fixture',
        endpoint: '/fixture',
        status_code: status,
        execution_time_ms: 10,
        created_at: new Date('2026-10-01T12:00:00Z'),
      })),
    });
  });
  afterAll(async () => {
    await app?.close();
  });
  it.each([
    [undefined, 4, 2],
    [200, 1, 0],
    [201, 1, 0],
    [400, 1, 1],
    [500, 1, 1],
    [404, 0, 0],
  ])(
    'intersects status %s with the error range',
    async (statusCode, total, errors) => {
      const query = {
        userId: Number(actor),
        method: 'post',
        statusCode,
        fromDate: '2026-10-01T00:00:00Z',
        toDate: '2026-10-02T00:00:00Z',
      } as QueryAuditLogDto;
      const result = await service.getAuditLogs(query);
      expect(result.summary).toEqual({
        totalLogs: total,
        successLogs: total - errors,
        errorLogs: errors,
        avgExecutionTimeMs: total ? 10 : 0,
      });
      expect(result.items).toHaveLength(total);
      expect(result.summary.totalLogs).toBe(
        result.summary.successLogs + result.summary.errorLogs,
      );
      expect(
        result.items.every(
          (item) =>
            item.userId === String(actor) &&
            item.method === 'POST' &&
            (!statusCode || item.statusCode === statusCode),
        ),
      ).toBe(true);
    },
  );
  it('keeps method and date filters on empty sets', async () => {
    for (const query of [
      { method: 'DELETE' },
      { fromDate: '2099-01-01T00:00:00Z' },
    ]) {
      const result = await service.getAuditLogs({
        userId: Number(actor),
        ...query,
      } as QueryAuditLogDto);
      expect(result.summary.totalLogs).toBe(0);
      expect(result.summary.successLogs).toBe(0);
      expect(result.summary.errorLogs).toBe(0);
      expect(result.items).toEqual([]);
    }
  });
  it('enforces 401, 403 and authorized HTTP access', async () => {
    await request(app.getHttpServer()).get('/api/audit-logs').expect(401);
    await request(app.getHttpServer())
      .get('/api/audit-logs')
      .set('Authorization', 'Bearer ' + noPermissionToken)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/audit-logs')
      .set('Authorization', 'Bearer ' + token)
      .expect(200);
  });
  it('persists repeated reads with JSON null responses and stable entry size', async () => {
    const endpoint = '/api/audit-logs?userId=' + String(actor);
    for (let index = 0; index < 3; index++) {
      const before = await db.audit_logs.count({
        where: { user_id: actor, endpoint },
      });
      await request(app.getHttpServer())
        .get(endpoint)
        .set('Authorization', 'Bearer ' + token)
        .expect(200);
      for (let attempt = 0; attempt < 100; attempt++) {
        if (
          (await db.audit_logs.count({
            where: { user_id: actor, endpoint },
          })) > before
        )
          break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const entries = await db.audit_logs.findMany({
        where: { user_id: actor, endpoint },
      });
      expect(entries.length).toBe(before + 1);
      expect(entries.every((entry) => entry.response_body === null)).toBe(true);
    }
  });
});
