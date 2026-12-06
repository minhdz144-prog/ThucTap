import {
  BUSINESS_TIME,
  FIELD_LENGTH,
  PAGINATION,
  VALIDATION_PATTERN,
} from '../../../../common/constant';

import { BadRequestException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
export class WarehouseQueryDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) warehouseId: number;
}
export class OperationQueryDto {
  @ApiPropertyOptional({ description: 'Omit to query authorized warehouses' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  warehouseId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.STATUS)
  status?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  search?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() fromDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() toDate?: string;
  @ApiPropertyOptional({ default: PAGINATION.FIRST_PAGE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  @Max(PAGINATION.MAX_PAGE)
  page: number = PAGINATION.FIRST_PAGE;
  @ApiPropertyOptional({ default: PAGINATION.DEFAULT_PAGE_SIZE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  @Max(PAGINATION.MAX_PAGE_SIZE)
  pageSize: number = PAGINATION.DEFAULT_PAGE_SIZE;
}
export function dateFilter(
  query: Pick<OperationQueryDto, 'fromDate' | 'toDate'>,
) {
  const boundary = (value: string | undefined, end: boolean) =>
    value &&
    new Date(
      VALIDATION_PATTERN.DATE_ONLY.test(value)
        ? `${value}T${end ? '23:59:59.999' : '00:00:00.000'}${BUSINESS_TIME.UTC_OFFSET}`
        : value,
    );
  const from = boundary(query.fromDate, false);
  const to = boundary(query.toDate, true);
  if (from && to && from > to)
    throw new BadRequestException('fromDate phải trước toDate');
  return { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
}

export class PendingStockQueryDto extends WarehouseQueryDto {
  @ApiPropertyOptional({
    description:
      'Lọc SKU/lô/vị trí đã nhận của phiếu nhập xác nhận; tồn RECV được tổng hợp chung',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  receiptId?: number;
}
