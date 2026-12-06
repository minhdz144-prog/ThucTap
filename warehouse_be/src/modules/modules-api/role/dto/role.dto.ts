import {
  FIELD_LENGTH,
  PERMISSION,
  PERMISSION_CODE_PATTERN,
  ROLE_CODE,
  VALIDATION_PATTERN,
} from '../../../../common/constant';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const normalizeUppercase = (value: unknown) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const normalizePermissionCodes = (value: unknown) =>
  Array.isArray(value) ? value.map(normalizeUppercase) : value;

export class CreateRoleDto {
  @ApiProperty({ example: ROLE_CODE.INVENTORY_AUDITOR })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.ROLE_CODE)
  @Matches(VALIDATION_PATTERN.ROLE_CODE, {
    message:
      'code must start with a letter and contain only uppercase letters, numbers, and underscores',
  })
  @Transform(({ value }) => normalizeUppercase(value))
  code: string;

  @ApiProperty({ example: 'Inventory Auditor' })
  @IsString()
  @MinLength(FIELD_LENGTH.NAME_MIN)
  @MaxLength(FIELD_LENGTH.NAME)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name: string;

  @ApiPropertyOptional({ example: 'Can review inventory information' })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.DESCRIPTION)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  description?: string;

  @ApiPropertyOptional({
    type: [String],
    example: [PERMISSION.INVENTORY.READ, PERMISSION.OUTBOUND.READ],
    description:
      'Permissions assigned when the role is created. Defaults to none.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(PERMISSION_CODE_PATTERN, {
    each: true,
    message: 'each permission code must use the MODULE.ACTION format',
  })
  @Transform(({ value }) => normalizePermissionCodes(value))
  permissionCodes?: string[];
}

export class UpdateRoleDto {
  @ApiPropertyOptional({ example: 'Senior Inventory Auditor' })
  @IsOptional()
  @IsString()
  @MinLength(FIELD_LENGTH.NAME_MIN)
  @MaxLength(FIELD_LENGTH.NAME)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name?: string;

  @ApiPropertyOptional({
    example: 'Can review inventory and outbound information',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.DESCRIPTION)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  description?: string | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AssignRolePermissionsDto {
  @ApiProperty({
    type: [String],
    example: [PERMISSION.INVENTORY.READ, PERMISSION.OUTBOUND.READ],
    description:
      'The complete permission set for the role. Send an empty array to remove all permissions.',
  })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(PERMISSION_CODE_PATTERN, {
    each: true,
    message: 'each permission code must use the MODULE.ACTION format',
  })
  @Transform(({ value }) => normalizePermissionCodes(value))
  permissionCodes: string[];
}
