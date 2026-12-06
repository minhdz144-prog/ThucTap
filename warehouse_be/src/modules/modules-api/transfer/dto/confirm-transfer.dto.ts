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

export class ConfirmTransferDto {
  @ApiProperty({
    description: 'Mã lệnh điều chuyển (Transfer No)',
    example: 'TR-20261002-001',
  })
  @IsString()
  @IsNotEmpty()
  transferNo: string;

  @ApiProperty({ description: 'ID Kho hàng thực hiện điều chuyển', example: 1 })
  @IsInt()
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({ description: 'ID Vị trí nguồn chứa hàng', example: 4 })
  @IsInt()
  @IsNotEmpty()
  fromLocationId: number;

  @ApiProperty({
    description: 'ID Vị trí đích chuyển đến (Bắt buộc là ô kệ dạng BIN)',
    example: 6,
  })
  @IsInt()
  @IsNotEmpty()
  toLocationId: number;

  @ApiProperty({ description: 'ID Sản phẩm nông sản (SKU)', example: 1 })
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
    description: 'Mã Lô sản phẩm (nếu SKU quản lý Lô)',
    example: 'LOT20261002',
    required: false,
  })
  @IsOptional()
  @IsString()
  lotNo?: string;

  @ApiProperty({
    description: 'Số lượng thực tế thực hiện điều chuyển',
    example: 25,
  })
  @IsNumber()
  @IsPositive()
  @Min(0.0001)
  quantity: number;

  @ApiProperty({
    description: 'ID Đơn vị tính (nếu không truyền sẽ dùng đơn vị chuẩn)',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  uomId?: number;

  @ApiProperty({
    description: 'Ghi chú xác nhận điều chuyển',
    example: 'Xác nhận di chuyển thành công',
    required: false,
  })
  @IsOptional()
  @IsString()
  note?: string;
}
