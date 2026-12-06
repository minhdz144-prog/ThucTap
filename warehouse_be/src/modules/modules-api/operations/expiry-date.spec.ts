import {
  addCalendarDays,
  businessToday,
  expiryDays,
  expiryRisk,
} from './expiry-date';
import { OperationsCoreService } from './operations-core.service';
describe('Business calendar expiry boundaries', () => {
  const now = new Date('2026-10-06T17:01:00Z');
  it('rolls to the next Vietnam day while UTC still belongs to the previous day', () => {
    expect(businessToday(now).toISOString()).toBe('2026-10-07T00:00:00.000Z');
  });
  it.each([
    [-1, 'EXPIRED'],
    [0, 'EXPIRING_3_DAYS'],
    [3, 'EXPIRING_3_DAYS'],
    [4, 'EXPIRING_7_DAYS'],
    [7, 'EXPIRING_7_DAYS'],
    [8, 'SAFE'],
  ])('classifies day %s as %s', (days, risk) => {
    const date = addCalendarDays(businessToday(now), days as number);
    expect(expiryDays(date, now)).toBe(days);
    expect(expiryRisk(date, now)).toBe(risk);
  });
  it('allows FEFO today and excludes yesterday consistently', () => {
    jest.useFakeTimers().setSystemTime(now);
    const core = new OperationsCoreService({} as any, {} as any, {} as any);
    const inv = {
      location: { is_active: true, is_pickable: true, purpose: 'STORAGE' },
      sku: { status: 'ACTIVE', is_expiry_tracked: true },
      lot: { status: 'ACTIVE', expiry_date: businessToday(now) },
    };
    expect(core.eligible(inv)).toBe(true);
    inv.lot.expiry_date = addCalendarDays(inv.lot.expiry_date, -1);
    expect(core.eligible(inv)).toBe(false);
    jest.useRealTimers();
  });
});
