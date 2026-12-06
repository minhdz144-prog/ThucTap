import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateBy,
} from 'class-validator';
import { PAGINATION } from '../../../../common/constant';
import {
  Identifier,
  isIdentifier,
} from '../../../../common/validation/numeric-contract';

export class DispatchOutboundDto {
  @ApiProperty({ type: String })
  @Identifier()
  warehouseId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  orderNo: string;

  @ApiProperty({ description: 'Stable request key for safe retries' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  requestId: string;

  @ApiProperty({ type: [String] })
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((id: unknown) =>
          typeof id === 'number' && Number.isSafeInteger(id) ? String(id) : id,
        )
      : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @ValidateBy({
    name: 'packageIds',
    validator: {
      validate: (value: unknown) =>
        Array.isArray(value) && value.every(isIdentifier),
      defaultMessage: () => 'packageIds phải là danh sách ID string hợp lệ',
    },
  })
  packageIds: string[];

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  carrierName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  trackingNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class DispatchHistoryQueryDto {
  @ApiProperty({ type: String }) @Identifier() warehouseId: string;
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGINATION.MAX_PAGE)
  page = 1;
  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  pageSize = 10;
}
