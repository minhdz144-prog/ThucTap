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

export class PickItemConfirmDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  allocationId?: number;
  @ApiProperty({
    description: 'ID bản ghi tồn kho nguồn tại kệ STORAGE',
    example: 10,
  })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  inventoryId: number;

  @ApiProperty({ description: 'Số lượng thực tế đã lấy từ kệ', example: 25 })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  pickedQuantity: number;
}

export class ConfirmPickDto {
  @ApiProperty({ description: 'Khóa gửi lặp ổn định cho lần lấy hàng này' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  requestKey: string;
  @ApiProperty({
    description: 'Mã đơn hàng xuất kho',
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
    description: 'ID Vị trí khu vực chờ xuất STAGING (phải là ô kệ dạng BIN)',
    example: 8,
  })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  stagingLocationId: number;

  @ApiProperty({
    description: 'Danh sách các vị trí ô kệ đã hoàn thành lấy hàng',
    type: [PickItemConfirmDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PickItemConfirmDto)
  picks: PickItemConfirmDto[];

  @ApiProperty({
    description: 'Ghi chú xác nhận lấy hàng',
    example: 'Đã hoàn thành lấy 100% hàng và chuyển sang ô STAGING-01',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  note?: string;
}
