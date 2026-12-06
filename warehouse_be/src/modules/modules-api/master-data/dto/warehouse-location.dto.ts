import {
  LOCATION_PURPOSE,
  LOCATION_TYPE,
  STATUS,
} from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  IsNumber,
  Min,
  IsIn,
} from 'class-validator';

export class CreateWarehouseDto {
  @ApiProperty({ example: 'WH01', description: 'Mã kho duy nhất' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'Kho Nông Sản TP.HCM', description: 'Tên nhà kho' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    example: 'Thủ Đức, TP. Hồ Chí Minh',
    description: 'Địa chỉ kho',
  })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({
    example: STATUS.ACTIVE,
    description: 'Trạng thái (ACTIVE / INACTIVE)',
  })
  @IsString()
  @IsIn([STATUS.ACTIVE, STATUS.INACTIVE])
  @IsOptional()
  status?: string;
}

export class UpdateWarehouseDto {
  @ApiPropertyOptional({ example: 'Kho Nông Sản TP.HCM' })
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 'Thủ Đức, TP. Hồ Chí Minh' })
  @IsString()
  @IsOptional()
  address?: string;
}

export class CreateLocationDto {
  @ApiProperty({ example: 1, description: 'ID nhà kho chứa vị trí này' })
  @IsInt()
  @IsNotEmpty()
  warehouseId: number;

  @ApiPropertyOptional({
    example: 1,
    description: 'ID ô kệ cha (nếu có cây vị trí)',
  })
  @IsInt()
  @IsOptional()
  parentId?: number;

  @ApiProperty({
    example: LOCATION_TYPE.BIN,
    description: 'Loại vị trí (ZONE, AISLE, RACK, BIN)',
  })
  @IsString()
  @IsIn([
    LOCATION_TYPE.ZONE,
    LOCATION_TYPE.AISLE,
    LOCATION_TYPE.RACK,
    LOCATION_TYPE.BIN,
  ])
  @IsNotEmpty()
  locationType: string;

  @ApiProperty({ example: 'A01-R01-B01', description: 'Mã vị trí trong kho' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({
    example: LOCATION_PURPOSE.STORAGE,
    description: 'Mục đích (RECV, STORAGE, STAGING, DAMAGED)',
  })
  @IsString()
  @IsIn([
    LOCATION_PURPOSE.RECV,
    LOCATION_PURPOSE.STORAGE,
    LOCATION_PURPOSE.STAGING,
    LOCATION_PURPOSE.QC,
    LOCATION_PURPOSE.DAMAGED,
    LOCATION_PURPOSE.NEAR_EXPIRY,
    LOCATION_PURPOSE.EXPIRED,
  ])
  @IsNotEmpty()
  purpose: string;

  @ApiPropertyOptional({
    example: 5000.0,
    description: 'Tải trọng tối đa (kg)',
  })
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxWeight?: number | null;

  @ApiPropertyOptional({ example: 10.5, description: 'Thể tích tối đa (m3)' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxVolume?: number | null;

  @ApiPropertyOptional({
    example: true,
    description: 'Cho phép nhân viên đến lấy hàng không',
  })
  @IsBoolean()
  @IsOptional()
  isPickable?: boolean;

  @ApiPropertyOptional({
    default: true,
    description: 'Cho phép cất/chuyển hàng vào ô',
  })
  @IsBoolean()
  @IsOptional()
  canPutaway?: boolean;

  @ApiPropertyOptional({
    default: true,
    description: 'Cho phép lưu trữ hàng tại ô',
  })
  @IsBoolean()
  @IsOptional()
  canStore?: boolean;
}

export class UpdateLocationDto {
  @ApiPropertyOptional({ example: 'A01-R01-B01' })
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  code?: string;

  @ApiPropertyOptional({ example: LOCATION_PURPOSE.STORAGE })
  @IsString()
  @IsIn([
    LOCATION_PURPOSE.RECV,
    LOCATION_PURPOSE.STORAGE,
    LOCATION_PURPOSE.STAGING,
    LOCATION_PURPOSE.QC,
    LOCATION_PURPOSE.DAMAGED,
    LOCATION_PURPOSE.NEAR_EXPIRY,
    LOCATION_PURPOSE.EXPIRED,
  ])
  @IsOptional()
  purpose?: string;

  @ApiPropertyOptional({ example: 5000 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxWeight?: number | null;

  @ApiPropertyOptional({ example: 10.5 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxVolume?: number | null;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  isPickable?: boolean;

  @ApiPropertyOptional({
    default: true,
    description: 'Cho phép cất/chuyển hàng vào ô',
  })
  @IsBoolean()
  @IsOptional()
  canPutaway?: boolean;

  @ApiPropertyOptional({
    default: true,
    description: 'Cho phép lưu trữ hàng tại ô',
  })
  @IsBoolean()
  @IsOptional()
  canStore?: boolean;
}
