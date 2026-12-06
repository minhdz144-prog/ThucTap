import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { RequestContext } from './request-context.types';

@Injectable()
export class RequestContextService {
  private readonly storage = new AsyncLocalStorage<RequestContext>();

  run<T>(context: RequestContext, callback: () => T): T {
    return this.storage.run(context, callback);
  }

  get current(): RequestContext | undefined {
    return this.storage.getStore();
  }

  requireActorId(): bigint {
    const actorId = this.current?.actorId;
    if (actorId === undefined) {
      throw new Error(
        'An authenticated audit actor is required for this write',
      );
    }
    return actorId;
  }
}
