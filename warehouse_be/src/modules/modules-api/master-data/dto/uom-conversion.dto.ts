import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, Min } from 'class-validator';
import {
  DecimalString,
  Identifier,
} from '../../../../common/validation/numeric-contract';

export class ConvertUomDto {
  @ApiProperty({ example: 1, description: 'ID nông sản (SKU)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({ example: 2, description: 'ID đơn vị tính nguồn (From UoM)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  fromUomId: number;

  @ApiPropertyOptional({
    example: 1,
    description:
      'ID đơn vị tính đích (To UoM). Nếu không truyền sẽ mặc định quy đổi về Base UoM',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  toUomId?: number;

  @ApiProperty({ example: 5, description: 'Số lượng cần quy đổi' })
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  @IsNotEmpty()
  quantity: number;
}

/** New contract, separate from the existing numeric endpoint during consumer rollout. */
export class ConvertUomExactDto {
  @ApiProperty({ example: '9007199254740993', type: String })
  @Identifier()
  skuId: string | number;

  @ApiProperty({ example: '2', type: String })
  @Identifier()
  fromUomId: string | number;

  @ApiPropertyOptional({ example: '1', type: String })
  @IsOptional()
  @Identifier()
  toUomId?: string | number;

  @ApiProperty({
    example: '0.1001',
    type: String,
    description: 'decimal(18,4); kết quả quy đổi làm tròn HALF_UP tại scale 4',
  })
  @DecimalString(4, '0.0001')
  quantity: string | number;
}
