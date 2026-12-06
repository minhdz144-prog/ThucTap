import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, Min, IsOptional } from 'class-validator';

export class SuggestPutawayDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  uomId?: number;
  @ApiProperty({ example: 1, description: 'ID nhà kho' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({ example: 1, description: 'ID nông sản (SKU)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({ example: 50, description: 'Số lượng cần cất vào kho' })
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  @IsNotEmpty()
  quantity: number;
}
