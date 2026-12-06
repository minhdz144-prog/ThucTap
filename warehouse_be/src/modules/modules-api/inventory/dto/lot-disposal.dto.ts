import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  DECIMAL_LIMIT,
  FIELD_LENGTH,
  PAGINATION,
} from '../../../../common/constant';

export class LotDisposalCandidatesDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  warehouseId: number;
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;
  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGINATION.MAX_PAGE_SIZE)
  pageSize: number = 20;
}

export class LotDisposalParamDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  lotId: number;
}

export class DisposeLotItemDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  inventoryId: number;
  @ApiProperty({ description: 'Số lượng hủy theo đơn vị cơ sở' })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  quantity: number;
}

export class DisposeLotDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  warehouseId: number;
  @ApiProperty({
    description: 'Mã yêu cầu ổn định; gửi lại cùng mã không hủy hai lần',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  operationNo: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(1000) reason: string;
  @ApiProperty({ type: [DisposeLotItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => DisposeLotItemDto)
  items: DisposeLotItemDto[];
}
