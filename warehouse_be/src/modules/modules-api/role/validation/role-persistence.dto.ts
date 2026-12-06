import { FIELD_LENGTH } from '../../../../common/constant';
import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsPositiveBigInt } from '../../../../common/validation';

export class CreateRolePersistenceDto {
  @IsString()
  @MaxLength(FIELD_LENGTH.ROLE_CODE)
  code: string;

  @IsString()
  @MinLength(FIELD_LENGTH.NAME_MIN)
  @MaxLength(FIELD_LENGTH.NAME)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.DESCRIPTION)
  description?: string | null;

  @IsPositiveBigInt()
  actorId: bigint;
}

export class UpdateRolePersistenceDto {
  @IsOptional()
  @IsString()
  @MinLength(FIELD_LENGTH.NAME_MIN)
  @MaxLength(FIELD_LENGTH.NAME)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.DESCRIPTION)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsPositiveBigInt()
  actorId: bigint;
}

export class AssignRolePermissionsPersistenceDto {
  @IsPositiveBigInt()
  roleId: bigint;

  @IsArray()
  @IsPositiveBigInt({ each: true })
  permissionIds: bigint[];

  @IsPositiveBigInt()
  actorId: bigint;
}
