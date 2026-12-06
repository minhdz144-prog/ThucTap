import {
  DECIMAL_LIMIT,
  STATUS,
  VALIDATION_PATTERN,
} from '../../../../common/constant';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { IsPositiveBigInt } from '../../../../common/validation';

export class CreateCycleCountSessionPersistenceDto {
  @IsPositiveBigInt()
  warehouseId!: bigint;

  @IsPositiveBigInt()
  locationId!: bigint;

  @IsIn([STATUS.IN_PROGRESS])
  status!: typeof STATUS.IN_PROGRESS;

  @IsPositiveBigInt()
  actorId!: bigint;
}

export class CreateCycleCountLocationLockPersistenceDto {
  @IsPositiveBigInt()
  cycleCountId!: bigint;

  @IsPositiveBigInt()
  locationId!: bigint;

  @IsPositiveBigInt()
  actorId!: bigint;
}

export class CreateCycleCountItemPersistenceDto {
  @IsPositiveBigInt()
  cycleCountId!: bigint;

  @IsPositiveBigInt()
  inventoryId!: bigint;

  @IsPositiveBigInt()
  locationId!: bigint;

  @IsPositiveBigInt()
  skuId!: bigint;

  @IsOptional()
  @IsPositiveBigInt()
  lotId?: bigint | null;

  @IsString()
  @MaxLength(DECIMAL_LIMIT.UNSIGNED_TEXT_LENGTH)
  @Matches(VALIDATION_PATTERN.NON_NEGATIVE_DECIMAL)
  systemQuantity!: string;

  @IsInt()
  @Min(0)
  systemVersion!: number;

  @IsPositiveBigInt()
  actorId!: bigint;
}
