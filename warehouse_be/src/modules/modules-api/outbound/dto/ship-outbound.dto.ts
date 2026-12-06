import { DECIMAL_LIMIT, FIELD_LENGTH } from '../../../../common/constant';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsString,
  MaxLength,
  IsNotEmpty,
  IsOptional,
  IsInt,
  Min,
  IsNumber,
  IsPositive,
  IsArray,
  ArrayMinSize,
  ValidateNested,
} from 'class-validator';

export class ShipItemDto {
  @ApiProperty({ description: 'ID SKU nông sản xuất đi', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({
    description: 'ID Lô sản phẩm xuất đi (nếu có)',
    example: 12,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  lotId?: number;

  @ApiProperty({
    description: 'Số lượng thực tế bàn giao xuất kho',
    example: 50,
  })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  quantity: number;
}

export class ShipOutboundDto {
  @ApiProperty({
    description: 'Mã đơn hàng xuất kho bàn giao vận chuyển',
    example: 'SO-20261005-001',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  orderNo: string;

  @ApiProperty({ description: 'ID Nhà kho xuất hàng', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({
    description: 'ID Vị trí STAGING đang chứa hàng xuất',
    example: 8,
  })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  stagingLocationId: number;

  @ApiProperty({
    description: 'Tên Đơn vị vận chuyển / Chành xe',
    example: 'Giao Hàng Nhanh - Xe Tải 59C-12345',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CUSTOMER_NAME)
  carrierName: string;

  @ApiProperty({
    description: 'Mã vận đơn / Số xe vận chuyển',
    example: 'GHN-987654321',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  trackingNumber?: string;

  @ApiProperty({
    description: 'Danh sách các mặt hàng thực tế bàn giao',
    type: [ShipItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ShipItemDto)
  items: ShipItemDto[];

  @ApiProperty({
    description: 'Ghi chú bàn giao vận chuyển',
    example: 'Đã hoàn tất đóng gói, bàn giao đầy đủ cho tài xế',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  note?: string;
}
