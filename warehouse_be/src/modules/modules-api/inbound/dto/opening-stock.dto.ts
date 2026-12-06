import { DECIMAL_LIMIT, FIELD_LENGTH } from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMinSize,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class OpeningStockItemDto {
  @ApiProperty({ example: 1, description: 'ID nông sản (SKU)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiPropertyOptional({
    example: 1,
    description:
      'ID ô kệ vị trí kho (nếu không truyền sẽ dùng vị trí mặc định STORAGE/RECV)',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  locationId?: number;

  @ApiPropertyOptional({
    example: 'LOT-TOMATO-20261002-01',
    description: 'Mã lô nông sản',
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

  @ApiProperty({ example: 100, description: 'Số lượng tồn đầu kỳ' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @Min(0.0001)
  @IsNotEmpty()
  quantity: number;
}

export class ImportOpeningStockDto {
  @ApiProperty({
    example: 'BATCH-INIT-20261002-01',
    description: 'Mã đợt Import chống chạy trùng (Idempotent Key)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  batchCode: string;

  @ApiProperty({ example: 1, description: 'ID nhà kho' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({
    type: [OpeningStockItemDto],
    description: 'Danh sách các mặt hàng tồn đầu kỳ cần import',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OpeningStockItemDto)
  items: OpeningStockItemDto[];
}
