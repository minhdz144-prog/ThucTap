import { DECIMAL_LIMIT, FIELD_LENGTH } from '../../../../common/constant';

import { Prisma } from '@prisma/client';
import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  buildMessage,
  ValidateBy,
  ValidationOptions,
} from 'class-validator';
import { IsPositiveBigInt } from '../../../../common/validation';

const decimal18_4 = (value: unknown): boolean => {
  if (
    !Prisma.Decimal.isDecimal(value) &&
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) {
    return false;
  }

  try {
    const decimal = new Prisma.Decimal(value);
    return (
      decimal.isFinite() &&
      decimal.decimalPlaces() <= DECIMAL_LIMIT.SCALE &&
      decimal.abs().lessThan(DECIMAL_LIMIT.ABS_EXCLUSIVE_MAX)
    );
  } catch {
    return false;
  }
};

export const IsDecimal18_4 = (
  validationOptions?: ValidationOptions,
): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isDecimal18_4',
      validator: {
        validate: decimal18_4,
        defaultMessage: buildMessage(
          (prefix) => `${prefix}$property must fit DECIMAL(18,4)`,
          validationOptions,
        ),
      },
    },
    validationOptions,
  );

export class InventoryCreatePersistenceDto {
  @IsPositiveBigInt()
  warehouseId: bigint;

  @IsPositiveBigInt()
  locationId: bigint;

  @IsPositiveBigInt()
  skuId: bigint;

  @IsPositiveBigInt()
  actorId: bigint;

  @IsOptional()
  @IsPositiveBigInt()
  lotId: bigint | null;

  @IsDecimal18_4()
  qtyOnHand: string;
}

export class InventoryUpdatePersistenceDto {
  @IsPositiveBigInt()
  actorId: bigint;

  @IsDecimal18_4()
  qtyOnHand: string;
}

export class MovementQuantityPersistenceDto {
  @IsDecimal18_4()
  qtyChange: string;
}

export class StockLedgerCreatePersistenceDto {
  @IsPositiveBigInt()
  warehouseId: bigint;

  @IsPositiveBigInt()
  locationId: bigint;

  @IsPositiveBigInt()
  skuId: bigint;

  @IsOptional()
  @IsPositiveBigInt()
  lotId: bigint | null;

  @IsPositiveBigInt()
  movementTypeId: bigint;

  @IsPositiveBigInt()
  referenceTypeId: bigint;

  @IsPositiveBigInt()
  actorId: bigint;

  @IsOptional()
  @IsPositiveBigInt()
  reversalOfId: bigint | null;

  @IsDecimal18_4()
  qtyChange: string;

  @IsDecimal18_4()
  qtyBefore: string;

  @IsDecimal18_4()
  qtyAfter: string;

  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  entryKey: string;

  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  referenceId: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  referenceLineId: string | null;

  @IsOptional()
  @IsUUID()
  transactionGroupId?: string;

  @IsOptional()
  @IsString()
  note: string | null;
}
