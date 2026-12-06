import { DECIMAL_LIMIT } from '../../../../common/constant';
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
  Min,
  ValidateNested,
} from 'class-validator';

export class ConfirmReceiptItemDto {
  @ApiProperty({ example: 1, description: 'ID dòng trong phiếu nhận hàng' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  lineId: number;

  @ApiProperty({ example: 1, description: 'ID nông sản (SKU)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({ example: 1, description: 'ID đơn vị tính (UoM)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  uomId: number;

  @ApiProperty({ example: 100, description: 'Số lượng thực tế nhận được' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @Min(0.0001)
  @IsNotEmpty()
  receivedQuantity: number;

  @ApiPropertyOptional({
    example: 'LOT-TOMATO-20261002-01',
    description: 'Mã Lô nông sản',
  })
  @IsString()
  @IsOptional()
  lotNo?: string;

  @ApiPropertyOptional({
    example: '2026-10-01',
    description: 'Ngày sản xuất (YYYY-MM-DD)',
  })
  @IsDateString()
  @IsOptional()
  manufacturedAt?: string;

  @ApiPropertyOptional({
    example: '2026-10-15',
    description: 'Hạn sử dụng (YYYY-MM-DD)',
  })
  @IsDateString()
  @IsOptional()
  expiryDate?: string;

  @ApiPropertyOptional({
    example: 1,
    description:
      'ID ô kệ vị trí cửa nhận RECV (nếu không truyền sẽ dùng vị trí RECV mặc định của kho)',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  locationId?: number;
}

export class ConfirmReceiptDto {
  @ApiProperty({ example: 1, description: 'ID phiếu tiếp nhận hàng (GRN)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  receiptId: number;

  @ApiProperty({
    example: 1,
    description: 'ID kho nhận hàng để kiểm tra quyền và phiếu',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  warehouseId: number;

  @ApiProperty({
    type: [ConfirmReceiptItemDto],
    description: 'Danh sách sản phẩm thực tế nhập kho',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ConfirmReceiptItemDto)
  receivedItems: ConfirmReceiptItemDto[];
}
