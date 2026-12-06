import { DecimalString } from '../../../../common/validation/numeric-contract';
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
  IsArray,
  ArrayMinSize,
  ValidateNested,
  IsDateString,
} from 'class-validator';

export class CreateOutboundOrderItemDto {
  @ApiProperty({ required: false, minimum: 0, maximum: 365 })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? 2 : value,
  )
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  minimumShelfLifeDays?: number;
  @ApiProperty({ description: 'ID SKU nông sản cần xuất', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({ description: 'Số lượng yêu cầu xuất', example: 50 })
  @DecimalString(DECIMAL_LIMIT.SCALE, '0.0001')
  quantity: number | string;

  @ApiProperty({
    description: 'ID Đơn vị tính (nếu không truyền dùng Base UoM)',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  uomId?: number;

  @ApiProperty({
    description: 'Đơn giá xuất kho / bán',
    example: 25000,
    required: false,
  })
  @IsOptional()
  @DecimalString(DECIMAL_LIMIT.SCALE)
  unitPrice?: number | string;
}

export class CreateOutboundOrderDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  pickingDueAt?: string;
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
    description: 'Mã Đơn hàng xuất kho (nếu không truyền tự sinh SO-UUID)',
    example: 'SO-20261005-001',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  orderNo?: string;

  @ApiProperty({ description: 'ID Nhà kho xuất hàng', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({
    description: 'Tên Khách hàng nhận hàng',
    example: 'Công ty Nông Sản Sạch TP.HCM',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CUSTOMER_NAME)
  customerName: string;

  @ApiProperty({
    description: 'Số điện thoại liên hệ khách hàng',
    example: '0901234567',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.ROLE_CODE)
  customerPhone?: string;

  @ApiProperty({
    description: 'Địa chỉ giao hàng chi tiết',
    example: '123 Đường Nguyễn Huệ, Quận 1, TP.HCM',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.DESCRIPTION)
  shippingAddress: string;

  @ApiProperty({
    description: 'Hạn giao hàng dự kiến (Delivery Date)',
    example: '2026-10-10T17:00:00.000Z',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  deliveryDate?: string;

  @ApiProperty({
    description: 'Ghi chú cho đơn hàng xuất kho',
    example: 'Giao hàng bảo quản mát 5 độ C',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  note?: string;

  @ApiProperty({
    description: 'Danh sách các mặt hàng nông sản xuất kho',
    type: [CreateOutboundOrderItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateOutboundOrderItemDto)
  items: CreateOutboundOrderItemDto[];
}
