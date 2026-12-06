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

export class ReservationItemDto {
  @ApiProperty({
    description: 'ID bản ghi Tồn kho (Inventory ID)',
    example: 10,
  })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  inventoryId: number;

  @ApiProperty({ description: 'Số lượng cần giữ chỗ', example: 25 })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  quantity: number;
}

export class ReserveOutboundDto {
  @ApiProperty({
    description: 'Mã đơn hàng xuất kho (Reference ID)',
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
    description: 'Danh sách các phân bổ tồn kho cần thực hiện Giữ chỗ',
    type: [ReservationItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReservationItemDto)
  allocations: ReservationItemDto[];

  @ApiProperty({
    description: 'Ghi chú giữ chỗ',
    example: 'Giữ chỗ tồn kho theo kết quả FEFO',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  note?: string;
}
