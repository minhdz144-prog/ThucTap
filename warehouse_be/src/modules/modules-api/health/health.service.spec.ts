import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { HealthService } from './health.service';
describe('Database readiness', () => {
  it('reports success only after a database query and returns 503 on failure', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ value: 1 }]) };
    const service = new HealthService(prisma as unknown as PrismaService);
    await expect(service.ready()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
    prisma.$queryRaw.mockRejectedValue(
      new Error('private database connection detail'),
    );
    await expect(service.ready()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(service.ready()).rejects.not.toThrow(
      'private database connection detail',
    );
  });
});
