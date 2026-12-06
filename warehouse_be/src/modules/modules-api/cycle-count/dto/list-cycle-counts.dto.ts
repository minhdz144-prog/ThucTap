import {
  PAGINATION,
  STATUS,
  VALIDATION_PATTERN,
} from '../../../../common/constant';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class ListCycleCountsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  warehouseId?: string;
  @ApiPropertyOptional({
    enum: [
      STATUS.IN_PROGRESS,
      STATUS.PENDING_APPROVAL,
      STATUS.COMPLETED,
      STATUS.REJECTED,
      STATUS.CANCELLED,
    ],
  })
  @IsOptional()
  @IsIn([
    STATUS.IN_PROGRESS,
    STATUS.PENDING_APPROVAL,
    STATUS.COMPLETED,
    STATUS.REJECTED,
    STATUS.CANCELLED,
  ])
  status?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  locationId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() fromDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() toDate?: string;
  @ApiPropertyOptional({ default: PAGINATION.FIRST_PAGE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  page = PAGINATION.FIRST_PAGE;
  @ApiPropertyOptional({
    default: PAGINATION.DEFAULT_PAGE_SIZE,
    maximum: PAGINATION.MAX_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  @Max(PAGINATION.MAX_PAGE_SIZE)
  limit = PAGINATION.DEFAULT_PAGE_SIZE;
}
