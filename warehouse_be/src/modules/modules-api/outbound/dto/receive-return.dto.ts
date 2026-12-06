import {
  DECIMAL_LIMIT,
  FIELD_LENGTH,
  ReturnDisposition,
  VALIDATION_PATTERN,
} from '../../../../common/constant';

import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsInt,
  Min,
  IsNumber,
  IsPositive,
  IsArray,
  ArrayMinSize,
  ValidateNested,
  IsEnum,
  MaxLength,
  Matches,
} from 'class-validator';

export { ReturnDisposition } from '../../../../common/constant';

export class ReturnItemDto {
  @ApiProperty({
    required: false,
    description: 'Dòng đơn xuất gốc; bắt buộc khi SKU/lô nằm ở nhiều dòng',
  })
  @IsOptional()
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  orderLineId?: string;

  @ApiProperty({ description: 'ID SKU nông sản hàng trả', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({
    description: 'ID Lô sản phẩm hàng trả (nếu có)',
    example: 12,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  lotId?: number;

  @ApiProperty({ description: 'Số lượng hàng trả lại', example: 5 })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  returnedQuantity: number;

  @ApiProperty({
    description:
      'Hướng phân loại xử lý: RESTOCK (Nhập kho bán lại), DAMAGED (Hàng lỗi/hủy), QC_PENDING (Chờ kiểm định)',
    enum: ReturnDisposition,
    example: ReturnDisposition.RESTOCK,
  })
  @IsEnum(ReturnDisposition)
  disposition: ReturnDisposition;

  @ApiProperty({
    description: 'ID Vị trí ô kệ tiếp nhận hàng trả (Bắt buộc dạng BIN)',
    example: 4,
  })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  targetLocationId: number;
}

export class ReceiveReturnDto {
  @ApiProperty({
    description: 'Mã phiếu ổn định để retry an toàn',
    example: 'RET-20261007-001',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  @Matches(VALIDATION_PATTERN.NON_WHITESPACE)
  returnNo: string;

  @ApiProperty({
    description: 'Mã đơn hàng xuất kho gốc (Original Order No)',
    example: 'SO-20261005-001',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  @Matches(VALIDATION_PATTERN.NON_WHITESPACE)
  originalOrderNo: string;

  @ApiProperty({ description: 'ID Nhà kho tiếp nhận hàng trả', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({
    description: 'Lý do khách hàng trả hàng',
    example: 'Bao bì hỏng nhẹ trong quá trình vận chuyển',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  @Matches(VALIDATION_PATTERN.NON_WHITESPACE)
  returnReason: string;

  @ApiProperty({
    description: 'Danh sách chi tiết các mặt hàng trả lại',
    type: [ReturnItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnItemDto)
  items: ReturnItemDto[];

  @ApiProperty({
    description: 'Ghi chú phiếu trả hàng',
    example: 'Đã hoàn tất kiểm tra cảm quan và phân loại tại cửa kho',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.NOTE)
  note?: string;
}
