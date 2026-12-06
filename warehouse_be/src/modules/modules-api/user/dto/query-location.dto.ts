import { PAGINATION } from '../../../../common/constant';
// dto/query-image.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class QueryUserDto {
  @ApiPropertyOptional({
    example: PAGINATION.FIRST_PAGE,
    description: 'Trang hiện tại',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  page: number = PAGINATION.FIRST_PAGE;

  @ApiPropertyOptional({
    example: PAGINATION.LEGACY_PAGE_SIZE,
    description: 'Số item mỗi trang',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  @Max(PAGINATION.MAX_PAGE_SIZE)
  pageSize: number = PAGINATION.LEGACY_PAGE_SIZE;

  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm',
  })
  @IsOptional()
  @IsString()
  keyword?: string;
}
