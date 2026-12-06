import { RequestContextService } from './request-context.service';

describe('RequestContextService', () => {
  let service: RequestContextService;

  beforeEach(() => {
    service = new RequestContextService();
  });

  it('keeps actor and warehouse context isolated across concurrent async work', async () => {
    const runRequest = (actorId: bigint, warehouseId: bigint) =>
      service.run(
        {
          actorId,
          warehouseScope: { kind: 'selected', warehouseId },
        },
        async () => {
          await new Promise((resolve) => setTimeout(resolve, 5));
          return {
            actorId: service.requireActorId(),
            warehouseScope: service.current?.warehouseScope,
          };
        },
      );

    await expect(
      Promise.all([runRequest(11n, 101n), runRequest(22n, 202n)]),
    ).resolves.toEqual([
      { actorId: 11n, warehouseScope: { kind: 'selected', warehouseId: 101n } },
      { actorId: 22n, warehouseScope: { kind: 'selected', warehouseId: 202n } },
    ]);
  });

  it('requires an actor before an authenticated write', () => {
    expect(() => service.requireActorId()).toThrow(
      'An authenticated audit actor is required for this write',
    );
  });
});
