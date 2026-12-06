import { firstValueFrom, defer } from 'rxjs';
import { GlobalAuditInterceptor } from './global-audit.interceptor';
import { RequestContextService } from '../../modules/modules-system/request-context/request-context.service';

describe('GlobalAuditInterceptor', () => {
  it('opens request context while subscribing to the handler observable', async () => {
    const requestContext = new RequestContextService();
    const interceptor = new GlobalAuditInterceptor(requestContext);
    const executionContext = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 45n },
          authorizedWarehouseScope: {
            kind: 'selected' as const,
            warehouseId: 7n,
          },
        }),
      }),
    } as never;
    const handler = {
      handle: () =>
        defer(() =>
          Promise.resolve({
            actorId: requestContext.current?.actorId,
            warehouseScope: requestContext.current?.warehouseScope,
          }),
        ),
    };

    await expect(
      firstValueFrom(interceptor.intercept(executionContext, handler)),
    ).resolves.toEqual({
      actorId: 45n,
      warehouseScope: { kind: 'selected', warehouseId: 7n },
    });
    expect(requestContext.current).toBeUndefined();
  });
});
