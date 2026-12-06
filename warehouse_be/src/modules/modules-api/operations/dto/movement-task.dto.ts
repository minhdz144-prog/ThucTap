import { DECIMAL_LIMIT, FIELD_LENGTH } from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  Min,
  IsOptional,
  IsString,
  MaxLength,
  IsArray,
  ArrayMinSize,
  ValidateNested,
  IsNumber,
  IsPositive,
} from 'class-validator';
export class MovementLineDto {
  @ApiProperty() @IsInt() @Min(1) skuId: number;
  @ApiProperty() @IsInt() @Min(1) fromLocationId: number;
  @ApiProperty() @IsInt() @Min(1) toLocationId: number;
  @ApiProperty()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  quantity: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) lotId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  lotNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) uomId?: number;
}
export class CreateMovementTaskDto {
  @ApiPropertyOptional({ description: 'Kho đích cho điều chuyển liên kho' })
  @IsOptional()
  @IsInt()
  @Min(1)
  destinationWarehouseId?: number;
  @ApiProperty() @IsInt() @Min(1) warehouseId: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  taskNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) receiptId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  note?: string;
  @ApiProperty({ type: [MovementLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => MovementLineDto)
  items: MovementLineDto[];
}
