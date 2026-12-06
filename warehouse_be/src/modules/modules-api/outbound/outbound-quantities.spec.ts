import { Prisma } from '@prisma/client';
import {
  splitActualQuantity,
  commercialQuantities,
} from './outbound-quantities';
const d = (v: number) => new Prisma.Decimal(v);
describe('Measured quantities and commercial UOM', () => {
  it('preserves the measured total over three lots at 4 decimal places', () => {
    const parts = splitActualQuantity(d(9.7), [d(4), d(3), d(3)]);
    expect(parts.map((p) => p.toNumber())).toEqual([3.88, 2.91, 2.91]);
    expect(
      splitActualQuantity(d(0.0001), [d(1), d(1), d(1)]).map((p) =>
        p.toNumber(),
      ),
    ).toEqual([0, 0, 0.0001]);
  });
  it('bills 9.7 kg using the original price per 5kg transaction unit', () => {
    const result = commercialQuantities(
      {
        unit_price: d(500000),
        requested_quantity: d(2),
        base_quantity: d(10),
        target_quantity: d(9.7),
      },
      d(9.7),
    );
    expect(result).toEqual({ billableQuantity: 1.94, lineAmount: 970000 });
  });
});
