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

export class CreateTransferRequestDto {
  @ApiProperty({ description: 'ID Kho hàng thực hiện điều chuyển', example: 1 })
  @IsInt()
  @IsNotEmpty()
  warehouseId: number;

  @ApiProperty({
    description: 'ID Vị trí nguồn chứa hàng hiện tại',
    example: 4,
  })
  @IsInt()
  @IsNotEmpty()
  fromLocationId: number;

  @ApiProperty({
    description: 'ID Vị trí đích cần chuyển hàng đến',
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
    description: 'Mã số Lô (nếu SKU quản lý Lô và tìm theo mã)',
    example: 'LOT20261002',
    required: false,
  })
  @IsOptional()
  @IsString()
  lotNo?: string;

  @ApiProperty({
    description: 'Số lượng hàng yêu cầu điều chuyển',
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
    description: 'Mã lệnh / phiếu yêu cầu điều chuyển',
    example: 'TR-20261002-001',
    required: false,
  })
  @IsOptional()
  @IsString()
  transferNo?: string;

  @ApiProperty({
    description: 'Ghi chú lý do / mục đích điều chuyển',
    example: 'Điều chuyển từ kệ A sang kệ B',
    required: false,
  })
  @IsOptional()
  @IsString()
  note?: string;
}
