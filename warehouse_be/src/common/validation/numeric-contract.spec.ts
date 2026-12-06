import { Prisma } from '@prisma/client';
import { exactDecimal, exactWire, identifier } from './numeric-contract';
describe('Exact numeric API contract', () => {
  it('preserves bigint identifiers and accepts only safe legacy numeric IDs', () => {
    expect(identifier('9007199254740993')).toBe('9007199254740993');
    expect(identifier(42)).toBe('42');
    for (const value of [
      9007199254740992,
      '9223372036854775808',
      '1.2',
      '0',
      '01',
      '1e3',
    ])
      expect(() => identifier(value)).toThrow();
  });
  it('enforces precision and scale without implicit rounding', () => {
    expect(exactDecimal('0.1001', 4).plus('0.2002').toString()).toBe('0.3003');
    expect(exactDecimal('99999999999999.9999', 4).toString()).toBe(
      '99999999999999.9999',
    );
    for (const value of ['0.00001', '100000000000000', 'NaN', '1e3'])
      expect(() => exactDecimal(value, 4)).toThrow();
  });
  it('maps nested IDs and decimals while leaving dates and counts intact', () => {
    const date = new Date('2026-10-10');
    expect(
      exactWire({
        id: 9007199254740993n,
        qty: new Prisma.Decimal('9.7'),
        date,
        count: 2,
        rows: [{ id: 1n }],
      }),
    ).toEqual({
      id: '9007199254740993',
      qty: '9.7',
      date,
      count: 2,
      rows: [{ id: '1' }],
    });
  });
});
