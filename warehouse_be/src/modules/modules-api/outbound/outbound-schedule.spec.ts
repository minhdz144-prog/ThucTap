import { BadRequestException } from '@nestjs/common';
import { pickingDeadline } from './outbound-schedule';

describe('Picking deadline boundary used by order create, edit and schedule update', () => {
  const now = new Date('2026-10-12T10:11:45Z');
  const delivery = '2026-10-12T11:00:00Z';
  it.each([
    ['past time on the current day', '2026-10-12T10:11:00Z'],
    ['same instant as now', now.toISOString()],
    ['after delivery', '2026-10-13T09:00:00+07:00'],
    ['invalid date', 'invalidZ'],
    ['no timezone', '2026-10-12T17:30'],
  ])('rejects %s', (_label, due) => {
    expect(() => pickingDeadline(delivery, due, now)).toThrow(
      BadRequestException,
    );
  });
  it('rejects a deadline without delivery', () => {
    expect(() => pickingDeadline(undefined, delivery, now)).toThrow(
      BadRequestException,
    );
  });
  it('allows no picking deadline, equality with delivery, and an equivalent local-zone timestamp', () => {
    expect(pickingDeadline(delivery, null, now)).toBeNull();
    expect(pickingDeadline(delivery, delivery, now)?.toISOString()).toBe(
      new Date(delivery).toISOString(),
    );
    expect(
      pickingDeadline(
        delivery,
        '2026-10-12T18:00:00+07:00',
        now,
      )?.toISOString(),
    ).toBe(new Date(delivery).toISOString());
  });
});
