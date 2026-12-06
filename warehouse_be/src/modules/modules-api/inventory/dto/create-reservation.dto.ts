import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { DECIMAL_LIMIT } from '../../../../common/constant';
import {
  DecimalString,
  Identifier,
} from '../../../../common/validation/numeric-contract';

export class CreateReservationDto {
  @ApiProperty({
    required: false,
    description:
      'Ngày giao cho giữ hàng ngoài đơn xuất. Đơn xuất dùng ngày đã lưu.',
  })
  @IsOptional()
  @IsDateString()
  deliveryDate?: string;
  @ApiProperty({
    example: '1',
    type: String,
    description:
      'ID dòng tồn kho; legacy number chỉ nhận trong giới hạn an toàn',
  })
  @Identifier()
  inventoryId: string | number;

  @ApiProperty({
    example: '30.0001',
    type: String,
    description: 'Base UoM; decimal(18,4), không tự làm tròn',
  })
  @DecimalString(DECIMAL_LIMIT.SCALE, '0.0001')
  quantity: string | number;

  @ApiProperty({
    example: '2',
    type: String,
    description: 'ID loại chứng từ gốc',
  })
  @Identifier()
  referenceTypeId: string | number;

  @ApiProperty({
    example: 'SO-2026-001',
    description: 'Mã chứng từ nguồn (ví dụ: Mã đơn xuất SO/PO)',
  })
  @IsString()
  @IsNotEmpty()
  referenceId: string;
}
