import { DECIMAL_LIMIT, FIELD_LENGTH } from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  Min,
  IsString,
  IsNotEmpty,
  IsOptional,
  MaxLength,
  IsNumber,
  IsPositive,
  IsArray,
  ArrayMinSize,
  ValidateNested,
} from 'class-validator';
export class PackageLineDto {
  @ApiProperty() @IsInt() @Min(1) allocationId: number;
  @ApiProperty()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  quantity: number;
}
export class PackOutboundDto {
  @ApiProperty() @IsInt() @Min(1) warehouseId: number;
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  orderNo: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  packageNo?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  weight?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHIPPING_LABEL)
  label?: string;
  @ApiProperty({ type: [PackageLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PackageLineDto)
  items: PackageLineDto[];
}
