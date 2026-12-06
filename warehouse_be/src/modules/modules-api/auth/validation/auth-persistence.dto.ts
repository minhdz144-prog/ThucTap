import { AccountLockStatus, STATUS } from '../../../../common/constant';

import {
  IsDate,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { IsPositiveBigInt } from '../../../../common/validation';

export class LoginStatePersistenceDto {
  @IsInt()
  @Min(0)
  failedLoginCount: number;

  @IsOptional()
  @IsDate()
  lockedUntil?: Date | null;

  @IsOptional()
  @IsDate()
  lastLoginAt?: Date | null;

  @IsIn([STATUS.ACTIVE, STATUS.LOCKED])
  status: AccountLockStatus;

  @IsPositiveBigInt()
  actorId: bigint;

  @IsOptional()
  @IsString()
  refreshTokenHash?: string | null;
}

export class TokenVersionPersistenceDto {
  @IsPositiveBigInt()
  actorId: bigint;

  @IsOptional()
  @IsString()
  refreshTokenHash?: string | null;
}
