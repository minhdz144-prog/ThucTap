import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { RequestContextService } from '../request-context/request-context.service';
import { WarehouseScope } from '../request-context/request-context.types';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor(private readonly requestContext: RequestContextService) {
    super();
  }

  withCurrentActor<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.withActor(this.requestContext.requireActorId(), operation);
  }

  currentActorId(): bigint {
    return this.requestContext.requireActorId();
  }

  currentWarehouseScope(): WarehouseScope | undefined {
    return this.requestContext.current?.warehouseScope;
  }

  async withActor<T>(
    actorId: bigint,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.actor_user_id', ${actorId.toString()}, true)`;
      return operation(tx);
    });
  }
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
