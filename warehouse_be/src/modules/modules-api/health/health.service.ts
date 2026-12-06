import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'up' };
    } catch {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        database: 'down',
      });
    }
  }
}
