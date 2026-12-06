import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class ValidateLotDto {
  @ApiProperty({ example: 1, description: 'ID nông sản (SKU)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiPropertyOptional({
    example: 'LOT-TOMATO-20261002-01',
    description: 'Mã Lô nông sản',
  })
  @IsString()
  @IsOptional()
  lotNo?: string;

  @ApiPropertyOptional({
    example: '2026-10-01',
    description: 'Ngày sản xuất (YYYY-MM-DD)',
  })
  @IsDateString()
  @IsOptional()
  manufacturedAt?: string;

  @ApiPropertyOptional({
    example: '2026-10-15',
    description: 'Hạn sử dụng (YYYY-MM-DD)',
  })
  @IsDateString()
  @IsOptional()
  expiryDate?: string;
}
