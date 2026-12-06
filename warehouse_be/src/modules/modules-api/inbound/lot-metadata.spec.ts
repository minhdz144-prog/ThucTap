import { assertExistingLotMetadata } from './lot-metadata';
import { ConflictException } from '@nestjs/common';
const lot = {
  lot_no: 'LOT-1',
  status: 'ACTIVE',
  manufactured_at: new Date('2026-10-07'),
  expiry_date: new Date('2026-10-17'),
};
describe('Existing lot consistency', () => {
  it('accepts matching dates and omitted optional manufacture date', () => {
    expect(() =>
      assertExistingLotMetadata(lot, { expiryDate: '2026-10-17' }),
    ).not.toThrow();
  });
  it.each([{ expiryDate: '2026-10-10' }, { manufacturedAt: '2026-10-08' }])(
    'rejects conflicting metadata %p',
    (input) => {
      expect(() => assertExistingLotMetadata(lot, input)).toThrow(
        ConflictException,
      );
    },
  );
  it('rejects a disposed lot even with the same dates', () => {
    expect(() =>
      assertExistingLotMetadata(
        { ...lot, status: 'DISPOSED' },
        { expiryDate: '2026-10-17' },
      ),
    ).toThrow(ConflictException);
  });
});
