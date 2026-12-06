import {
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { FIELD_LENGTH, STATUS } from '../../../../common/constant';
import { IsPositiveBigInt } from '../../../../common/validation';
import { DecimalString } from '../../../../common/validation/numeric-contract';

export class InventoryBalancePersistenceDto {
  @IsNumber()
  @Min(0)
  quantityReserved: number;

  @IsNumber()
  @Min(0)
  quantityAvailable: number;

  @IsInt()
  @Min(0)
  version: number;
}

export class ReservationPersistenceDto {
  @IsPositiveBigInt()
  inventoryId: bigint;

  @IsPositiveBigInt()
  referenceTypeId: bigint;

  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  referenceId: string;

  @DecimalString(4, '0.0001')
  quantity: string;

  @IsIn([STATUS.ACTIVE])
  status: typeof STATUS.ACTIVE;

  @IsPositiveBigInt()
  actorId: bigint;
}
