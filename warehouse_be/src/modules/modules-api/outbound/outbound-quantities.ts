import { Prisma } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

/** Split a measured total across its existing lots, preserving the exact total. */
export function splitActualQuantity(
  actual: Prisma.Decimal,
  quantities: Prisma.Decimal[],
): Prisma.Decimal[] {
  const total = quantities.reduce((a, b) => a.plus(b), new Prisma.Decimal(0));
  if (!total.greaterThan(0))
    throw new BadRequestException('Chưa có hàng đã soạn để cân');
  let used = new Prisma.Decimal(0);
  return quantities.map((quantity, index) => {
    const part =
      index === quantities.length - 1
        ? actual.minus(used)
        : actual
            .mul(quantity)
            .div(total)
            .toDecimalPlaces(4, Prisma.Decimal.ROUND_DOWN);
    used = used.plus(part);
    return part;
  });
}

export function baseUnitPrice(line: {
  unit_price: Prisma.Decimal;
  requested_quantity: Prisma.Decimal;
  base_quantity: Prisma.Decimal;
}) {
  return line.unit_price.mul(line.requested_quantity).div(line.base_quantity);
}

export function commercialQuantities(
  line: {
    unit_price: Prisma.Decimal;
    requested_quantity: Prisma.Decimal;
    base_quantity: Prisma.Decimal;
    target_quantity: Prisma.Decimal;
  },
  quantity: Prisma.Decimal,
) {
  return {
    billableQuantity: quantity
      .mul(line.requested_quantity)
      .div(line.base_quantity)
      .toDecimalPlaces(4)
      .toNumber(),
    lineAmount: quantity.mul(baseUnitPrice(line)).toDecimalPlaces(4).toNumber(),
  };
}
