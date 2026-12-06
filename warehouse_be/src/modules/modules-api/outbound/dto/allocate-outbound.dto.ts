import { DECIMAL_LIMIT, FIELD_LENGTH } from '../../../../common/constant';
import { ApiProperty } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsString,
  MaxLength,
  IsNotEmpty,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsNumber,
  IsPositive,
  IsArray,
  ArrayMinSize,
  ValidateNested,
  IsDateString,
} from 'class-validator';

export class AllocateItemDto {
  @ApiProperty({ description: 'ID SKU nông sản cần cấp phát FEFO', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({ description: 'Số lượng cần cấp phát', example: 50 })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  quantity: number;

  @ApiProperty({
    description: 'ID Đơn vị tính (nếu không truyền dùng Base UoM)',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  uomId?: number;
}

export class AllocateOutboundDto {
  @ApiProperty({
    required: false,
    default: 2,
    minimum: 0,
    maximum: 365,
    description: 'Số ngày còn hạn tối thiểu sau ngày giao',
  })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? 2 : value,
  )
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  minimumShelfLifeDays?: number;

  @ApiProperty({
    required: false,
    description:
      'Ngày giao cho phân bổ thử. Đơn đã lưu luôn dùng ngày giao của đơn.',
  })
  @IsOptional()
  @IsDateString()
  deliveryDate?: string;

  @ApiProperty({ description: 'ID Nhà kho thực hiện xuất hàng', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({
    description: 'Mã đơn hàng xuất kho (nếu có)',
    example: 'SO-20261005-001',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  orderNo?: string;

  @ApiProperty({
    description: 'Danh sách các item cần cấp phát tồn kho theo FEFO',
    type: [AllocateItemDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AllocateItemDto)
  items?: AllocateItemDto[];
}
