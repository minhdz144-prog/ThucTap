import { WAREHOUSE_SCOPE_MODE } from '../constant';
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, Subscription } from 'rxjs';
import { RequestContextService } from '../../modules/modules-system/request-context/request-context.service';
import {
  RequestContext,
  WarehouseScope,
} from '../../modules/modules-system/request-context/request-context.types';

interface AuthorizedRequest {
  user?: { id?: bigint };
  authorizedWarehouseScope?: WarehouseScope;
}

@Injectable()
export class GlobalAuditInterceptor implements NestInterceptor {
  constructor(private readonly requestContext: RequestContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthorizedRequest>();
    const store: RequestContext = {
      actorId: request.user?.id,
      warehouseScope: request.authorizedWarehouseScope ?? {
        kind: WAREHOUSE_SCOPE_MODE.PUBLIC,
      },
    };

    return new Observable((subscriber) =>
      this.requestContext.run(store, () => {
        let inner: Subscription;
        try {
          inner = next.handle().subscribe(subscriber);
        } catch (error) {
          subscriber.error(error);
          return;
        }
        return () => inner.unsubscribe();
      }),
    );
  }
}
