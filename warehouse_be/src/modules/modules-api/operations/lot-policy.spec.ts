import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  lotCanCirculate,
  minimumOutboundExpiry,
  minimumShelfLifeDays,
  outboundLotEligible,
  assertOutboundLot,
} from './lot-policy';
import { businessToday } from './expiry-date';

describe('Delivery shelf life policy', () => {
  const stock = (expiry: string | null, status = 'ACTIVE', tracked = true) => ({
    sku: { status: 'ACTIVE', is_expiry_tracked: tracked },
    lot: expiry
      ? { status, expiry_date: new Date(expiry), lot_no: 'LOT' }
      : null,
  });
  const saved = process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS;
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-08T08:00:00Z'));
    delete process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS;
  });
  afterEach(() => {
    jest.useRealTimers();
    if (saved === undefined) delete process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS;
    else process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS = saved;
  });

  it.each(['2026-10-08', '2026-10-09', '2026-10-10'])(
    'rejects expiry %s for delivery on October 9',
    (expiry) => {
      expect(
        outboundLotEligible(
          stock(expiry),
          minimumOutboundExpiry(new Date('2026-10-09')),
        ),
      ).toBe(false);
    },
  );
  it.each(['2026-10-11', '2026-10-12'])(
    'accepts expiry %s inclusively',
    (expiry) => {
      expect(
        outboundLotEligible(
          stock(expiry),
          minimumOutboundExpiry(new Date('2026-10-09')),
        ),
      ).toBe(true);
    },
  );
  it('supports customer choices from zero to 365 days and defaults blank settings to two', () => {
    process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS = '3';
    const min = minimumOutboundExpiry(new Date('2026-10-09'));
    expect(outboundLotEligible(stock('2026-10-11'), min)).toBe(false);
    expect(outboundLotEligible(stock('2026-10-12'), min)).toBe(true);
    process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS = '1';
    expect(minimumShelfLifeDays()).toBe(1);
    process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS = '0';
    expect(minimumShelfLifeDays()).toBe(0);
    process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS = ' ';
    expect(minimumShelfLifeDays()).toBe(2);
    for (const value of ['-1', '366', '1.5', 'abc']) {
      process.env.OUTBOUND_MIN_SHELF_LIFE_DAYS = value;
      expect(minimumShelfLifeDays).toThrow();
    }
  });
  it('zero allows expiry on receipt day but never allows expired stock', () => {
    const delivery = new Date('2026-10-09');
    const zero = minimumOutboundExpiry(delivery, new Date(), 0);
    expect(zero?.toISOString()).toBe('2026-10-09T00:00:00.000Z');
    expect(outboundLotEligible(stock('2026-10-09'), zero)).toBe(true);
    expect(outboundLotEligible(stock('2026-10-08'), zero)).toBe(false);
    expect(outboundLotEligible(stock('2026-10-10', 'EXPIRED'), zero)).toBe(
      false,
    );
    expect(minimumOutboundExpiry(delivery, new Date(), 365)).not.toBeNull();
    for (const value of [-1, 366, 0.5, NaN])
      expect(() => minimumOutboundExpiry(delivery, new Date(), value)).toThrow(
        BadRequestException,
      );
  });
  it('uses the Vietnam delivery calendar, including month/year/leap boundaries', () => {
    expect(
      minimumOutboundExpiry(new Date('2026-10-08T18:00:00Z'))?.toISOString(),
    ).toBe('2026-10-11T00:00:00.000Z');
    expect(minimumOutboundExpiry(new Date('2026-12-31'))?.toISOString()).toBe(
      '2027-01-02T00:00:00.000Z',
    );
    expect(minimumOutboundExpiry(new Date('2028-02-28'))?.toISOString()).toBe(
      '2028-03-01T00:00:00.000Z',
    );
  });
  it('requires a delivery date for dated stock but exempts non-perishable lotless SKUs', () => {
    expect(() => assertOutboundLot(stock('2026-10-15'), null)).toThrow(
      BadRequestException,
    );
    expect(() =>
      assertOutboundLot(stock(null, 'ACTIVE', false), null),
    ).not.toThrow();
  });
  it('blocks overdue delivery dates instead of silently using the old threshold', () => {
    expect(() => minimumOutboundExpiry(new Date('2026-10-07'))).toThrow(
      ConflictException,
    );
  });
  it('rejects EXPIRED lots regardless of their date and missing expiry on tracked SKUs', () => {
    expect(
      outboundLotEligible(
        stock('2026-10-20', 'EXPIRED'),
        minimumOutboundExpiry(new Date('2026-10-09')),
      ),
    ).toBe(false);
    expect(
      outboundLotEligible(
        stock(null),
        minimumOutboundExpiry(new Date('2026-10-09')),
      ),
    ).toBe(false);
  });
  it('blocks yesterday without relying on the expiry job, keeping today valid for circulation only', () => {
    expect(lotCanCirculate(stock('2026-10-07'))).toBe(false);
    expect(lotCanCirculate(stock('2026-10-08'))).toBe(true);
    jest.setSystemTime(new Date('2026-10-08T17:00:00Z'));
    expect(businessToday().toISOString().slice(0, 10)).toBe('2026-10-09');
    expect(lotCanCirculate(stock('2026-10-08'))).toBe(false);
  });
});
