import { DECIMAL_LIMIT, FIELD_LENGTH } from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMinSize,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateReceiptItemDto {
  @ApiProperty({ example: 1, description: 'ID nông sản SKU' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({ example: 100, description: 'Số lượng dự kiến nhận' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @Min(0.0001)
  @IsNotEmpty()
  expectedQuantity: number;

  @ApiProperty({ example: 1, description: 'ID đơn vị tính (UoM)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  uomId: number;

  @ApiPropertyOptional({ description: 'Mã lô dự kiến nhận' })
  @IsString()
  @IsOptional()
  @MaxLength(FIELD_LENGTH.CODE)
  lotNo?: string;

  @ApiPropertyOptional({ description: 'Ngày sản xuất (YYYY-MM-DD)' })
  @IsDateString()
  @IsOptional()
  manufacturedAt?: string;

  @ApiPropertyOptional({ description: 'Hạn sử dụng (YYYY-MM-DD)' })
  @IsDateString()
  @IsOptional()
  expiryDate?: string;

  @ApiPropertyOptional({
    example: 'Cà chua tươi hữu cơ đạt chuẩn VietGAP',
    description: 'Ghi chú từng dòng',
  })
  @IsString()
  @IsOptional()
  note?: string;
}

export class CreateReceiptDto {
  @ApiProperty({ example: 1, description: 'ID nhà cung cấp nông sản' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  supplierId: number;

  @ApiProperty({ example: 1, description: 'ID nhà kho nhận hàng' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  warehouseId: number;

  @ApiPropertyOptional({
    example: 'GRN-20261002-001',
    description: 'Mã phiếu nhận hàng (Nếu bỏ trống hệ thống tự sinh mã)',
  })
  @IsString()
  @IsOptional()
  @MaxLength(FIELD_LENGTH.CODE)
  receiptNo?: string;

  @ApiPropertyOptional({
    example: 'Phiếu tiếp nhận đợt hàng cà chua buổi sáng',
    description: 'Ghi chú chung',
  })
  @IsString()
  @IsOptional()
  note?: string;

  @ApiProperty({
    type: [CreateReceiptItemDto],
    description: 'Danh sách sản phẩm nông sản tiếp nhận',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateReceiptItemDto)
  items: CreateReceiptItemDto[];
}
