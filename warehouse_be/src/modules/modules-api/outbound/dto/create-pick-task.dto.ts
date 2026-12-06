import { FIELD_LENGTH } from '../../../../common/constant';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsOptional,
  Min,
  MaxLength,
} from 'class-validator';

export class CreatePickTaskDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  assignedTo?: number;
  @ApiProperty({
    description: 'Mã đơn hàng xuất kho cần lấy hàng',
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
    description: 'Ghi chú cho nhân viên gom hàng (Picker)',
    example: 'Lấy hàng theo thứ tự ưu tiên dẫy kệ A -> B',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.SHORT_NOTE)
  note?: string;
}
