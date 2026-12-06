import { FIELD_LENGTH, ROLE_CODE } from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'Nguyễn Minh Huy' })
  @IsString()
  @IsNotEmpty()
  @MinLength(FIELD_LENGTH.NAME_MIN)
  @MaxLength(FIELD_LENGTH.FULL_NAME)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name: string;

  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  @MaxLength(FIELD_LENGTH.EMAIL)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email: string;

  @ApiProperty({ example: '12345678' })
  @IsString()
  @MinLength(FIELD_LENGTH.PASSWORD_MIN)
  @MaxLength(FIELD_LENGTH.PASSWORD_MAX)
  password: string;

  @ApiPropertyOptional({ example: '0912345678' })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.PHONE)
  phone?: string;

  @ApiPropertyOptional({ example: '2000-10-01' })
  @IsOptional()
  @IsDateString()
  birthDay?: string;

  @ApiPropertyOptional({ example: 'male' })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.GENDER)
  gender?: string;

  @ApiPropertyOptional({ example: ROLE_CODE.VIEWER })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  role?: string;

  @ApiPropertyOptional({ example: 1, description: 'Null for a global role' })
  @IsOptional()
  @IsInt()
  @Min(1)
  warehouseId?: number;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/avatar.jpg',
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.AVATAR_URL)
  avatar?: string;
}
