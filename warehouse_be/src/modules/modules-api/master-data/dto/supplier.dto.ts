import { DECIMAL_LIMIT, STATUS } from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  IsNumber,
  IsIn,
  Min,
} from 'class-validator';

export class CreateSupplierDto {
  @ApiProperty({ example: 'SUP001', description: 'Mã nhà cung cấp' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({
    example: 'Nông Trại Đà Lạt Fresh',
    description: 'Tên nhà cung cấp',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: '0312345678', description: 'Mã số thuế' })
  @IsString()
  @IsOptional()
  taxCode?: string;

  @ApiPropertyOptional({
    example: 'Nguyễn Văn Định',
    description: 'Tên người liên hệ',
  })
  @IsString()
  @IsOptional()
  contactName?: string;

  @ApiPropertyOptional({
    example: 'dinh@dalatfresh.com',
    description: 'Email liên hệ',
  })
  @IsString()
  @IsOptional()
  contactEmail?: string;

  @ApiPropertyOptional({ example: '0909123456', description: 'Số điện thoại' })
  @IsString()
  @IsOptional()
  contactPhone?: string;

  @ApiPropertyOptional({
    example: 'TP. Đà Lạt, Lâm Đồng',
    description: 'Địa chỉ',
  })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({
    example: STATUS.ACTIVE,
    description: 'Trạng thái (ACTIVE / INACTIVE)',
  })
  @IsString()
  @IsOptional()
  status?: string;
}

export class UpdateSupplierDto {
  @ApiPropertyOptional({
    example: 'Nông Trại Đà Lạt Fresh (Updated)',
    description: 'Tên nhà cung cấp',
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: '0312345678', description: 'Mã số thuế' })
  @IsString()
  @IsOptional()
  taxCode?: string;

  @ApiPropertyOptional({
    example: 'Nguyễn Văn Định',
    description: 'Tên người liên hệ',
  })
  @IsString()
  @IsOptional()
  contactName?: string;

  @ApiPropertyOptional({
    example: 'dinh@dalatfresh.com',
    description: 'Email liên hệ',
  })
  @IsString()
  @IsOptional()
  contactEmail?: string;

  @ApiPropertyOptional({ example: '0909123456', description: 'Số điện thoại' })
  @IsString()
  @IsOptional()
  contactPhone?: string;

  @ApiPropertyOptional({
    example: 'TP. Đà Lạt, Lâm Đồng',
    description: 'Địa chỉ',
  })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({
    example: STATUS.ACTIVE,
    description: 'Trạng thái (ACTIVE / INACTIVE)',
  })
  @IsString()
  @IsOptional()
  status?: string;
}

export class CreateSkuSupplierDto {
  @ApiProperty({ example: 1, description: 'ID nông sản (SKU)' })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuId: number;

  @ApiProperty({ example: 1, description: 'ID nhà cung cấp' })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  supplierId: number;

  @ApiPropertyOptional({
    example: 'DALAT-TOMATO-A1',
    description: 'Mã sản phẩm của Nhà cung cấp',
  })
  @IsString()
  @IsOptional()
  supplierSkuCode?: string;

  @ApiPropertyOptional({
    example: 25000,
    description: 'Giá nhập từ nhà cung cấp (Bảng giá)',
  })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @Min(0)
  @IsOptional()
  purchasePrice?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Có phải NCC ưu tiên hay không',
  })
  @IsBoolean()
  @IsOptional()
  isPreferred?: boolean;
}

export class UpdateSkuSupplierDto {
  @ApiPropertyOptional({
    example: 'DALAT-TOMATO-A1-NEW',
    description: 'Mã sản phẩm của Nhà cung cấp',
  })
  @IsString()
  @IsOptional()
  supplierSkuCode?: string;

  @ApiPropertyOptional({
    example: 26000,
    description: 'Giá nhập từ nhà cung cấp (Bảng giá)',
  })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.SCALE })
  @Min(0)
  @IsOptional()
  purchasePrice?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Có phải NCC ưu tiên hay không',
  })
  @IsBoolean()
  @IsOptional()
  isPreferred?: boolean;

  @ApiPropertyOptional({
    example: STATUS.ACTIVE,
    description: 'Trạng thái (ACTIVE / INACTIVE)',
  })
  @IsString()
  @IsIn([STATUS.ACTIVE, STATUS.INACTIVE])
  @IsOptional()
  status?: string;
}

export class QuerySkuSupplierDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'Lọc theo ID sản phẩm (SKU)',
  })
  @IsInt()
  @IsOptional()
  skuId?: number;

  @ApiPropertyOptional({ example: 1, description: 'Lọc theo ID nhà cung cấp' })
  @IsInt()
  @IsOptional()
  supplierId?: number;
}
