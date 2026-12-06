import {
  DECIMAL_LIMIT,
  FIELD_LENGTH,
  ReturnDisposition,
  VALIDATION_PATTERN,
} from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ReturnOperationDto {
  @ApiProperty() @IsInt() @Min(1) warehouseId: number;
  @ApiProperty({ description: 'Mã thao tác ổn định cho retry' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  @Matches(VALIDATION_PATTERN.NON_WHITESPACE)
  operationNo: string;
}
export class ReturnQcItemDto {
  @ApiProperty()
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  receiptEntryId: string;
  @ApiProperty()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  quantity: number;
  @ApiProperty({ enum: [ReturnDisposition.RESTOCK, ReturnDisposition.DAMAGED] })
  @IsIn([ReturnDisposition.RESTOCK, ReturnDisposition.DAMAGED])
  disposition: ReturnDisposition;
  @ApiProperty() @IsInt() @Min(1) targetLocationId: number;
}
export class ReturnQcDto extends ReturnOperationDto {
  @ApiProperty({ type: [ReturnQcItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnQcItemDto)
  items: ReturnQcItemDto[];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.NOTE)
  note?: string;
}
export class ReturnReverseDto extends ReturnOperationDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @Matches(VALIDATION_PATTERN.NON_WHITESPACE)
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  reason: string;
}

export class ReturnDestroyItemDto {
  @ApiProperty({ description: 'Bút toán nhận DAMAGED hoặc QC_IN vào DAMAGED' })
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  stockEntryId: string;
  @ApiProperty()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  quantity: number;
}
export class ReturnDestroyDto extends ReturnReverseDto {
  @ApiProperty({ type: [ReturnDestroyItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnDestroyItemDto)
  items: ReturnDestroyItemDto[];
}
