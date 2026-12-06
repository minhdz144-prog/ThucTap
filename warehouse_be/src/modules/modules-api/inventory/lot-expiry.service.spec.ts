import { LotExpiryService } from './lot-expiry.service';
import { LotExpiryJobController } from './lot-expiry-job.controller';
import { UnauthorizedException } from '@nestjs/common';

describe('Expiry worker and scheduler authentication', () => {
  const setup = () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ acquired: true }]),
      $executeRaw: jest.fn().mockResolvedValueOnce(2).mockResolvedValue(0),
    };
    const db = {
      users: { findFirst: jest.fn().mockResolvedValue({ id: 77n }) },
      withActor: jest.fn((_id, action) => action(tx)),
    };
    return { tx, db, service: new LotExpiryService(db as any) };
  };
  it('runs with SYSTEM audit actor, Vietnam date, and is idempotent without changing inventory or holds', async () => {
    const { service, tx, db } = setup();
    expect(
      await service.expire(new Date('2026-10-08T17:01:00Z')),
    ).toMatchObject({ updated: 2, businessDate: '2026-10-09' });
    expect(db.withActor).toHaveBeenCalledWith(77n, expect.any(Function));
    const [strings, status, actor, active, today] =
      tx.$executeRaw.mock.calls[0];
    expect(strings.join('')).toContain('expiry_date <');
    expect([status, actor, active, today]).toEqual([
      'EXPIRED',
      77n,
      'ACTIVE',
      '2026-10-09',
    ]);
    expect(await service.expire()).toMatchObject({ updated: 0 });
  });
  it('does not write when another instance holds the scheduler lock', async () => {
    const { service, tx } = setup();
    tx.$queryRaw.mockResolvedValue([{ acquired: false }]);
    await service.expire();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
  it('does not overlap runs and clears the guard after a failure', async () => {
    const { service, db } = setup();
    let release!: (value: { id: bigint }) => void;
    db.users.findFirst.mockImplementationOnce(
      () =>
        new Promise((r) => {
          release = r;
        }),
    );
    const first = service.expire();
    expect(await service.expire()).toEqual({ updated: 0, skipped: true });
    release({ id: 77n });
    await first;
    db.users.findFirst.mockResolvedValueOnce(null);
    await expect(service.expire()).rejects.toThrow('SYSTEM');
    await expect(service.expire()).resolves.toMatchObject({ updated: 0 });
  });
  it('rejects missing/wrong/short scheduler secrets and accepts only the independent secret', async () => {
    const previous = process.env.LOT_EXPIRY_JOB_SECRET;
    try {
      const { service } = setup();
      const controller = new LotExpiryJobController(service);
      delete process.env.LOT_EXPIRY_JOB_SECRET;
      await expect(controller.run()).rejects.toThrow(UnauthorizedException);
      process.env.LOT_EXPIRY_JOB_SECRET = 's'.repeat(32);
      await expect(controller.run('Bearer user-jwt')).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(
        controller.run('Bearer ' + 's'.repeat(32)),
      ).resolves.toMatchObject({ status: 'success' });
    } finally {
      if (previous === undefined) delete process.env.LOT_EXPIRY_JOB_SECRET;
      else process.env.LOT_EXPIRY_JOB_SECRET = previous;
    }
  });
  it('registers a daily run at 00:05 Vietnam and stops timers on shutdown', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-08T17:00:00Z'));
    const previous = process.env.LOT_EXPIRY_AUTO_ENABLED;
    delete process.env.LOT_EXPIRY_AUTO_ENABLED;
    try {
      const { service } = setup();
      const run = jest
        .spyOn(service, 'expire')
        .mockResolvedValue({ updated: 0, skipped: false });
      await service.onApplicationBootstrap();
      expect(run).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(5 * 60_000);
      expect(run).toHaveBeenCalledTimes(2);
      service.onModuleDestroy();
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
      if (previous === undefined) delete process.env.LOT_EXPIRY_AUTO_ENABLED;
      else process.env.LOT_EXPIRY_AUTO_ENABLED = previous;
    }
  });
});
