import {
  DECIMAL_LIMIT,
  STATUS,
  VALIDATION_PATTERN,
} from '../../../../common/constant';
import { IsIn, IsString, Matches, MaxLength } from 'class-validator';
import { IsPositiveBigInt } from '../../../../common/validation';

export class UpdateCycleCountItemPersistenceDto {
  @IsPositiveBigInt()
  id!: bigint;

  @IsString()
  @MaxLength(DECIMAL_LIMIT.UNSIGNED_TEXT_LENGTH)
  @Matches(VALIDATION_PATTERN.NON_NEGATIVE_DECIMAL)
  countedQuantity!: string;

  @IsString()
  @MaxLength(DECIMAL_LIMIT.SIGNED_TEXT_LENGTH)
  @Matches(VALIDATION_PATTERN.SIGNED_DECIMAL)
  variance!: string;

  @IsPositiveBigInt()
  actorId!: bigint;
}

export class CreateInventoryAdjustmentPersistenceDto {
  @IsPositiveBigInt()
  cycleCountId!: bigint;

  @IsIn([STATUS.PENDING])
  status!: typeof STATUS.PENDING;

  @IsPositiveBigInt()
  actorId!: bigint;
}

export class UpdateInventoryAdjustmentPersistenceDto {
  @IsPositiveBigInt()
  id!: bigint;

  @IsIn([STATUS.APPROVED, STATUS.REJECTED])
  status!: typeof STATUS.APPROVED | typeof STATUS.REJECTED;

  @IsPositiveBigInt()
  actorId!: bigint;
}

export class UpdateCycleCountSessionPersistenceDto {
  @IsPositiveBigInt()
  id!: bigint;

  @IsIn([
    STATUS.PENDING_APPROVAL,
    STATUS.COMPLETED,
    STATUS.REJECTED,
    STATUS.CANCELLED,
  ])
  status!:
    | typeof STATUS.PENDING_APPROVAL
    | typeof STATUS.COMPLETED
    | typeof STATUS.REJECTED;

  @IsPositiveBigInt()
  actorId!: bigint;
}
