import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';

export class ConfirmPutawayDto {
  @ApiProperty({ description: 'ID Kho hàng', example: 1 })
  @IsInt()
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({
    description:
      'ID Vị trí nguồn (ví dụ: vị trí RECV hoặc vị trí hiện tại đang chứa hàng)',
    example: 4,
  })
  @IsInt()
  @IsNotEmpty()
  fromLocationId: number;

  @ApiProperty({
    description: 'ID Vị trí đích cất hàng (Loại vị trí BIN)',
    example: 5,
  })
  @IsInt()
  @IsNotEmpty()
  toLocationId: number;

  @ApiProperty({ description: 'ID Sản phẩm (SKU)', example: 1 })
  @IsInt()
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({
    description: 'ID Lô sản phẩm (nếu SKU quản lý Lô)',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  lotId?: number;

  @ApiProperty({
    description: 'Mã Lô sản phẩm (nếu SKU quản lý Lô và tìm theo mã)',
    example: 'LOT-REC-1790919711186',
    required: false,
  })
  @IsOptional()
  @IsString()
  lotNo?: string;

  @ApiProperty({ description: 'Số lượng cất hàng', example: 50 })
  @IsNumber()
  @IsPositive()
  @Min(0.0001)
  quantity: number;

  @ApiProperty({
    description:
      'ID Đơn vị tính (nếu không truyền sẽ dùng đơn vị mặc định của SKU)',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  uomId?: number;

  @ApiProperty({
    description: 'Mã lệnh / Mã chứng từ cất hàng',
    example: 'PA-20261002-001',
    required: false,
  })
  @IsOptional()
  @IsString()
  putawayNo?: string;

  @ApiProperty({
    description: 'Ghi chú cất hàng',
    example: 'Cất hàng từ RECV vào kệ STORAGE A01-R01-B01',
    required: false,
  })
  @IsOptional()
  @IsString()
  note?: string;
}
