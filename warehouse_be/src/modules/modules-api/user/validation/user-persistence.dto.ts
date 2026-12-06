import {
  AccountLockStatus,
  FIELD_LENGTH,
  STATUS,
} from '../../../../common/constant';

import {
  IsBoolean,
  IsDate,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsPositiveBigInt } from '../../../../common/validation';

export class CreateUserPersistenceDto {
  @IsEmail()
  @MaxLength(FIELD_LENGTH.EMAIL)
  email: string;

  @IsString()
  @MinLength(FIELD_LENGTH.NAME_MIN)
  @MaxLength(FIELD_LENGTH.FULL_NAME)
  fullName: string;

  @IsString()
  @MinLength(FIELD_LENGTH.STATUS)
  passwordHash: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.PHONE)
  phone?: string | null;

  @IsOptional()
  @IsDate()
  birthDay?: Date | null;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.GENDER)
  gender?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.AVATAR_URL)
  avatar?: string | null;

  @IsPositiveBigInt()
  roleId: bigint;

  @IsOptional()
  @IsPositiveBigInt()
  warehouseId?: bigint | null;

  @IsPositiveBigInt()
  actorId: bigint;
}

export class UpdateUserPersistenceDto {
  @IsOptional()
  @IsString()
  @MinLength(FIELD_LENGTH.NAME_MIN)
  @MaxLength(FIELD_LENGTH.FULL_NAME)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.PHONE)
  phone?: string | null;

  @IsOptional()
  @IsDate()
  birthDay?: Date | null;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.GENDER)
  gender?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.AVATAR_URL)
  avatar?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(FIELD_LENGTH.STATUS)
  passwordHash?: string;

  @IsBoolean()
  incrementTokenVersion: boolean;

  @IsPositiveBigInt()
  actorId: bigint;
}

export class RoleAssignmentPersistenceDto {
  @IsPositiveBigInt()
  userId: bigint;

  @IsPositiveBigInt()
  roleId: bigint;

  @IsOptional()
  @IsPositiveBigInt()
  warehouseId?: bigint | null;

  @IsOptional()
  @IsDate()
  expiresAt?: Date | null;

  @IsPositiveBigInt()
  actorId: bigint;
}

export class RoleRevocationPersistenceDto {
  @IsPositiveBigInt()
  assignmentId: bigint;

  @IsPositiveBigInt()
  actorId: bigint;
}

export class SoftDeleteUserPersistenceDto {
  @IsPositiveBigInt()
  userId: bigint;

  @IsDate()
  deletedAt: Date;

  @IsPositiveBigInt()
  actorId: bigint;
}

export class UserLockStatePersistenceDto {
  @IsIn([STATUS.ACTIVE, STATUS.LOCKED])
  status: AccountLockStatus;

  @IsInt()
  @Min(0)
  failedLoginCount: number;

  @IsOptional()
  @IsDate()
  lockedUntil?: Date | null;

  @IsPositiveBigInt()
  actorId: bigint;
}
