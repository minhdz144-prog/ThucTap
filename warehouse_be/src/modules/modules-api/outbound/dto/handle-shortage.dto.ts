import { DecimalString } from '../../../../common/validation/numeric-contract';
import {
  DECIMAL_LIMIT,
  FIELD_LENGTH,
  ShortageAction,
} from '../../../../common/constant';

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  MaxLength,
  IsNotEmpty,
  IsOptional,
  IsInt,
  Min,
  IsNumber,
  IsPositive,
  IsEnum,
  IsDateString,
} from 'class-validator';

export { ShortageAction } from '../../../../common/constant';

export class HandleShortageDto {
  @ApiPropertyOptional({
    type: String,
    description: 'Một đơn vị cơ sở thay thế đáp ứng bao nhiêu đơn vị cơ sở gốc',
  })
  @IsOptional()
  @DecimalString(6, '0.000001')
  equivalentFactor?: string | number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  customerConfirmation?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  substitutionReason?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  customerConfirmedAt?: string;
  @ApiPropertyOptional({
    description: 'Khóa chống gửi lặp; bắt buộc khi báo thiếu lúc soạn',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  requestKey?: string;

  @ApiPropertyOptional({
    description:
      'Lượng thiếu thực tế khi đang soạn; mặc định toàn bộ phần chưa soạn',
  })
  @IsOptional()
  @DecimalString(4, '0.0001')
  missingQuantity?: number | string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  lineId?: number;
  @ApiProperty({
    description: 'Mã đơn hàng xuất kho bị thiếu tồn',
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

  @ApiProperty({ description: 'ID SKU bị thiếu tồn kho', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiPropertyOptional({
    description: 'Tương thích API cũ; backend tự tính từ đơn đã lưu',
    example: 50,
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  requestedQuantity?: number;

  @ApiPropertyOptional({
    description: 'Tương thích API cũ; backend tự tính từ tồn kho',
    example: 30,
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @Min(0)
  availableQuantity?: number;

  @ApiProperty({
    description:
      'Phương án xử lý thiếu hàng: SHORT_SHIP (Xuất bớt), SUBSTITUTION (Đổi SKU), BACKORDER (Giao bù sau)',
    enum: ShortageAction,
    example: ShortageAction.SHORT_SHIP,
  })
  @IsEnum(ShortageAction)
  action: ShortageAction;

  @ApiProperty({
    description: 'ID SKU thay thế (Bắt buộc nếu chọn phương án SUBSTITUTION)',
    example: 2,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  substituteSkuId?: number;

  @ApiProperty({
    description: 'Ghi chú xử lý thiếu hàng',
    example: 'Khách hàng chấp nhận xuất bớt 30kg và hủy 20kg thiếu',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  note?: string;
}
