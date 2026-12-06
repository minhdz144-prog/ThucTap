import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PAGINATION } from '../../../../common/constant';
import { Identifier } from '../../../../common/validation/numeric-contract';

export class QueryInventoryDto {
  @ApiPropertyOptional({ description: 'Search SKU, category, lot or location' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({ enum: ['valid', 'near', 'expired', 'untracked'] })
  @IsOptional()
  @IsIn(['valid', 'near', 'expired', 'untracked'])
  expiry?: 'valid' | 'near' | 'expired' | 'untracked';

  @ApiPropertyOptional({ enum: ['normal', 'low', 'empty'] })
  @IsOptional()
  @IsIn(['normal', 'low', 'empty'])
  stock?: 'normal' | 'low' | 'empty';

  @ApiPropertyOptional({
    description: 'Exact category name; empty category uses __none__',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  category?: string;

  @ApiPropertyOptional({
    enum: ['updated', 'expiry', 'sku'],
    default: 'updated',
  })
  @IsOptional()
  @IsIn(['updated', 'expiry', 'sku'])
  sort?: 'updated' | 'expiry' | 'sku';

  @ApiPropertyOptional({ example: 1, description: 'Filter by Warehouse ID' })
  @IsOptional()
  @Identifier()
  warehouseId?: number | string;

  @ApiPropertyOptional({
    example: 1024,
    description: 'Filter by BIN Location ID',
  })
  @IsOptional()
  @Identifier()
  locationId?: number | string;

  @ApiPropertyOptional({ example: 2001, description: 'Filter by SKU ID' })
  @IsOptional()
  @Identifier()
  skuId?: number | string;

  @ApiPropertyOptional({
    example: PAGINATION.FIRST_PAGE,
    default: PAGINATION.FIRST_PAGE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  @Max(PAGINATION.MAX_PAGE)
  page?: number = PAGINATION.FIRST_PAGE;

  @ApiPropertyOptional({
    example: PAGINATION.LEGACY_PAGE_SIZE,
    default: PAGINATION.LEGACY_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  @Max(PAGINATION.MAX_PAGE_SIZE)
  pageSize?: number = PAGINATION.LEGACY_PAGE_SIZE;
}
