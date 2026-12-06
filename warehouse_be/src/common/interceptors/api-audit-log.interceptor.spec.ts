import { ExecutionContext, HttpException } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { ApiAuditLogInterceptor } from './api-audit-log.interceptor';
import {
  AuditLogService,
  CreateAuditLogData,
} from '../../modules/modules-system/audit-log/audit-log.service';

describe('ApiAuditLogInterceptor', () => {
  const createLog = jest.fn<Promise<void>, [CreateAuditLogData]>();
  const interceptor = new ApiAuditLogInterceptor({
    createLog,
  } as unknown as AuditLogService);
  beforeEach(() => createLog.mockReset().mockResolvedValue(undefined));
  async function execute(
    url: string,
    error = false,
    method = 'GET',
    body: unknown = { ok: true },
  ) {
    const req = {
      originalUrl: url,
      url,
      path: url.split('?')[0],
      method,
      headers: {},
      socket: {},
      query: {},
      body: {},
    };
    const context = {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as unknown as ExecutionContext;
    const result = lastValueFrom(
      interceptor.intercept(context, {
        handle: () =>
          error
            ? throwError(() => new HttpException('Fixture failure', 400))
            : of(body),
      }),
    );
    if (error) await expect(result).rejects.toThrow('Fixture failure');
    else expect(await result).toEqual(body);
    return req;
  }
  it.each([
    '/api/health',
    '/api/health?probe=1',
    '/api/health/',
    '/API/HEALTH',
  ])('skips actual health route %s', async (url) => {
    await execute(url);
    expect(createLog).not.toHaveBeenCalled();
  });
  it.each([
    '/api/users?redirect=/health',
    '/api/health-history',
    '/api/users/health',
    '/api/healthy',
  ])('audits ordinary pathname or query %s', async (url) => {
    await execute(url);
    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: url, statusCode: 200 }),
    );
  });
  it('audits errors even with a health query', async () => {
    await execute('/api/users?q=/health', true);
    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        errorMessage: 'Fixture failure',
      }),
    );
  });
  it('keeps audit read metadata without accumulating response history', async () => {
    for (let index = 0; index < 5; index++) {
      await execute('/api/audit-logs?page=1', false, 'GET', {
        items: createLog.mock.calls.map(([data]) => data),
        secret: 'fixture',
      });
      const entry = createLog.mock.calls[index][0];
      expect(entry.responseBody).toBeUndefined();
      expect(entry).toEqual(
        expect.objectContaining({
          method: 'GET',
          endpoint: '/api/audit-logs?page=1',
          statusCode: 200,
          executionTimeMs: expect.any(Number),
        }),
      );
    }
    expect(
      new Set(
        createLog.mock.calls.map(
          ([data]) => JSON.stringify({ ...data, executionTimeMs: 0 }).length,
        ),
      ).size,
    ).toBe(1);
  });
  it.each(['/api/audit-logs-export', '/api/users?q=/api/audit-logs'])(
    'keeps sanitized responses for other endpoints %s',
    async (url) => {
      await execute(url, false, 'GET', { token: 'fixture', label: 'normal' });
      expect(createLog.mock.calls[0][0].responseBody).toEqual({
        token: '[REDACTED]',
        label: 'normal',
      });
    },
  );
  it('keeps successful requests successful when audit writing rejects', async () => {
    createLog.mockRejectedValueOnce(new Error('Fixture database failure'));
    await execute('/api/users');
  });
  it.each([false, true])(
    'masks raw URL secrets on success/error (%s) without mutating the request',
    async (error) => {
      const url =
        '/api/users?auth%5Ftoken=fixture-sensitive&refresh_token_hash=fixture-hash&token=fixture-sensitive&token=fixture-second&label=keep%20this';
      const req = await execute(url, error);
      const payload = createLog.mock.calls[0][0];
      expect(JSON.stringify(payload)).not.toMatch(
        /fixture-sensitive|fixture-hash|fixture-second/,
      );
      expect(payload.endpoint).toContain('label=keep%20this');
      expect(payload.endpoint).toContain('auth%5Ftoken=%5BREDACTED%5D');
      expect(req.originalUrl).toBe(url);
    },
  );
  it('does not exclude other methods on the health pathname', async () => {
    await execute('/api/health', false, 'POST');
    expect(createLog).toHaveBeenCalled();
  });
});
