import { DECIMAL_LIMIT, FIELD_LENGTH } from '../../../../common/constant';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  MaxLength,
  IsNotEmpty,
  IsOptional,
  IsInt,
  Min,
  IsNumber,
  IsPositive,
} from 'class-validator';

export class CatchWeightDto {
  @ApiProperty() @IsInt() @Min(1) warehouseId: number;
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  lineId?: number;
  @ApiProperty({
    description: 'Mã đơn hàng xuất kho',
    example: 'SO-20261005-001',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  orderNo: string;

  @ApiProperty({
    description: 'ID SKU nông sản áp dụng Catch Weight',
    example: 1,
  })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({
    description: 'Số lượng lý thuyết theo đơn vị (bao/thùng/kiện)',
    example: 10,
  })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  theoreticalQuantity: number;

  @ApiProperty({
    description: 'Số cân thực tế đo được (kg/gam)',
    example: 104.5,
  })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @IsPositive()
  actualWeight: number;

  @ApiProperty({
    description: 'ID Đơn vị tính cân nặng (ví dụ: kg, g)',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  uomId?: number;

  @ApiProperty({
    description: 'Ghi chú số cân thực tế',
    example: 'Cân thực tế 10 bao cà chua đạt 104.5kg (+4.5% chênh lệch)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  note?: string;
}
