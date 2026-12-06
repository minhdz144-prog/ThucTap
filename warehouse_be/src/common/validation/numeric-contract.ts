import { applyDecorators, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Transform } from 'class-transformer';
import { ValidateBy } from 'class-validator';

export function isIdentifier(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[1-9]\d{0,18}$/.test(value) &&
    BigInt(value) <= 9223372036854775807n
  );
}

export function identifier(value: unknown): string {
  const candidate =
    typeof value === 'number' && Number.isSafeInteger(value)
      ? String(value)
      : value;
  if (!isIdentifier(candidate))
    throw new BadRequestException(
      'ID phải là chuỗi số nguyên dương trong giới hạn bigint',
    );
  return candidate;
}

export function Identifier() {
  return applyDecorators(
    Transform(({ value }) =>
      typeof value === 'number' && Number.isSafeInteger(value)
        ? String(value)
        : value,
    ),
    ValidateBy({
      name: 'identifier',
      validator: {
        validate: isIdentifier,
        defaultMessage: () =>
          '$property phải là ID số nguyên dương dạng string',
      },
    }),
  );
}

export function exactDecimal(
  value: string | number | Prisma.Decimal,
  scale: number,
  precision = 18,
) {
  if (
    typeof value === 'number' &&
    (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
  )
    throw new BadRequestException(
      'Số legacy vượt giới hạn an toàn; hãy gửi decimal string',
    );
  const text = value.toString();
  if (!/^-?\d+(\.\d+)?$/.test(text))
    throw new BadRequestException('Số thập phân không hợp lệ');
  const amount = new Prisma.Decimal(text);
  if (
    amount.decimalPlaces() > scale ||
    amount.abs().gte(new Prisma.Decimal(10).pow(precision - scale))
  )
    throw new BadRequestException(
      `Giá trị vượt precision ${precision}, scale ${scale}; không tự làm tròn`,
    );
  return amount;
}

/** Decimal text at the boundary; safe legacy numbers remain temporarily accepted. */
export function DecimalString(scale: number, minimum = '0', precision = 18) {
  return applyDecorators(
    Transform(({ value }) =>
      typeof value === 'number' &&
      Number.isFinite(value) &&
      Math.abs(value) <= Number.MAX_SAFE_INTEGER
        ? String(value)
        : value,
    ),
    ValidateBy({
      name: 'decimalString',
      validator: {
        validate: (value: unknown) => {
          if (typeof value !== 'string') return false;
          try {
            return exactDecimal(value, scale, precision).gte(minimum);
          } catch {
            return false;
          }
        },
        defaultMessage: () =>
          `$property phải là decimal string >= ${minimum}, precision ${precision}, scale ${scale}`,
      },
    }),
  );
}

/** Explicit per-module wire contract; legacy endpoints keep their existing serializer. */
export type ExactWire<T> = T extends bigint | Prisma.Decimal
  ? string
  : T extends Date
    ? T
    : T extends readonly (infer Item)[]
      ? ExactWire<Item>[]
      : T extends object
        ? { [Key in keyof T]: ExactWire<T[Key]> }
        : T;
export function exactWire<T>(value: T): ExactWire<T> {
  if (typeof value === 'bigint' || Prisma.Decimal.isDecimal(value))
    return value.toString() as ExactWire<T>;
  if (value instanceof Date || value === null || typeof value !== 'object')
    return value as ExactWire<T>;
  if (Array.isArray(value))
    return value.map((item) => exactWire(item)) as ExactWire<T>;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, exactWire(item)]),
  ) as ExactWire<T>;
}
