import { ROLE_CODE } from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { Transform } from 'class-transformer';
import { IsFutureDateString } from '../../../../common/validation';

export class AssignRoleDto {
  @ApiProperty({ example: ROLE_CODE.RECEIVER })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  role: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Omit for a global assignment',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  warehouseId?: number;

  @ApiPropertyOptional({ example: '2027-01-01T00:00:00Z' })
  @IsOptional()
  @IsFutureDateString()
  expiresAt?: string;
}
