import { ExpiryRiskFilter, PAGINATION } from '../../../../common/constant';

import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min, Max, IsEnum } from 'class-validator';

export { ExpiryRiskFilter } from '../../../../common/constant';

export class InventoryVisualQueryDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'Bỏ trống để xem các kho được cấp quyền',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  warehouseId?: number;

  @ApiPropertyOptional({
    example: 4,
    description: 'ID vị trí / ô kệ / khu vực',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  locationId?: number;

  @ApiPropertyOptional({ example: 1, description: 'ID sản phẩm SKU' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  skuId?: number;

  @ApiPropertyOptional({
    enum: ExpiryRiskFilter,
    default: ExpiryRiskFilter.ALL,
    description:
      'Lọc cảnh báo hạn sử dụng nông sản (EXPIRING_3_DAYS, EXPIRING_7_DAYS, EXPIRED, SAFE, ALL)',
  })
  @IsOptional()
  @IsEnum(ExpiryRiskFilter)
  expiryRisk?: ExpiryRiskFilter;

  @ApiPropertyOptional({
    example: 'TOMATO',
    description: 'Từ khóa tìm kiếm (SKU, Lot, Vị trí)',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    example: PAGINATION.FIRST_PAGE,
    default: PAGINATION.FIRST_PAGE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  page?: number = PAGINATION.FIRST_PAGE;

  @ApiPropertyOptional({
    example: PAGINATION.DEFAULT_PAGE_SIZE,
    default: PAGINATION.DEFAULT_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  @Max(PAGINATION.MAX_PAGE_SIZE)
  limit?: number = PAGINATION.DEFAULT_PAGE_SIZE;
}
