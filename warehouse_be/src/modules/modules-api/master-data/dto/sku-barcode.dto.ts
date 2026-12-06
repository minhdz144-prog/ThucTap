import {
  BARCODE_FORMAT,
  DECIMAL_LIMIT,
  FIELD_LENGTH,
  STATUS,
} from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsCloudinaryImageUrl } from '../../../../common/validation/cloudinary-image-url';
import { Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  Max,
  IsIn,
  MaxLength,
  IsNumber,
  IsPositive,
  IsArray,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';

export class SkuUnitDto {
  @ApiProperty({ description: 'Đơn vị giao dịch bổ sung, khác đơn vị cơ sở' })
  @IsInt()
  @Min(1)
  uomId: number;

  @ApiProperty({
    example: 12,
    description: 'Số đơn vị cơ sở trên một đơn vị giao dịch',
  })
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.FACTOR_SCALE })
  @IsPositive()
  @Max(999_999_999_999.9999) // PostgreSQL numeric(18, 6) upper bound
  factorToBase: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateSkuDto {
  @ApiPropertyOptional({ type: [SkuUnitDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SkuUnitDto)
  units?: SkuUnitDto[];
  @ApiPropertyOptional({ description: 'Khối lượng kg trên một đơn vị chuẩn' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.DIMENSION_SCALE })
  @IsPositive()
  weightPerBaseUnit?: number;
  @ApiPropertyOptional({ description: 'Thể tích m3 trên một đơn vị chuẩn' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.DIMENSION_SCALE })
  @IsPositive()
  volumePerBaseUnit?: number;
  @ApiPropertyOptional({
    description:
      'Cloudinary secure_url uploaded directly by the frontend; null means no image',
    type: String,
    nullable: true,
    maxLength: FIELD_LENGTH.IMAGE_URL,
  })
  @IsOptional()
  @IsCloudinaryImageUrl()
  imageUrl?: string | null;

  @ApiProperty({ example: 'SKU-TOMATO-01', description: 'Mã SKU duy nhất' })
  @IsString()
  @IsNotEmpty()
  skuCode: string;

  @ApiProperty({ example: 'Cà chua Đà Lạt Tươi', description: 'Tên nông sản' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 1, description: 'ID danh mục' })
  @IsInt()
  @IsOptional()
  categoryId?: number;

  @ApiPropertyOptional({
    example: 'Cà chua tươi hữu cơ',
    description: 'Mô tả chi tiết',
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    example: STATUS.ACTIVE,
    description: 'Trạng thái (DRAFT / ACTIVE / INACTIVE)',
  })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Có quản lý theo Lô hay không',
  })
  @IsBoolean()
  @IsOptional()
  isLotTracked?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Có quản lý Hạn sử dụng hay không',
  })
  @IsBoolean()
  @IsOptional()
  isExpiryTracked?: boolean;

  @ApiPropertyOptional({
    example: false,
    description: 'Có quản lý Cân thực tế (Catch Weight) hay không',
  })
  @IsBoolean()
  @IsOptional()
  isCatchWeight?: boolean;

  @ApiPropertyOptional({
    example: 14,
    description: 'Hạn bảo quản mặc định (ngày)',
  })
  @IsInt()
  @Min(1)
  @IsOptional()
  defaultShelfLifeDays?: number;

  @ApiPropertyOptional({
    example: 1,
    description: 'ID đơn vị tính cơ sở (Base UoM)',
  })
  @IsInt()
  @IsOptional()
  uomId?: number;
}

export class UpdateSkuDto {
  @ApiPropertyOptional({
    type: [SkuUnitDto],
    description: 'Upsert đơn vị bổ sung; bỏ qua thì giữ nguyên',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SkuUnitDto)
  units?: SkuUnitDto[];
  @ApiPropertyOptional({ description: 'Khối lượng kg trên một đơn vị chuẩn' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.DIMENSION_SCALE })
  @IsPositive()
  weightPerBaseUnit?: number;
  @ApiPropertyOptional({ description: 'Thể tích m3 trên một đơn vị chuẩn' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: DECIMAL_LIMIT.DIMENSION_SCALE })
  @IsPositive()
  volumePerBaseUnit?: number;
  @ApiPropertyOptional({
    description:
      'Cloudinary secure_url; omit to preserve the image, null to remove it',
    type: String,
    nullable: true,
    maxLength: FIELD_LENGTH.IMAGE_URL,
  })
  @IsOptional()
  @IsCloudinaryImageUrl()
  imageUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isLotTracked?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isExpiryTracked?: boolean;

  @ApiPropertyOptional({ example: 'Cà chua Đà Lạt Loại 1' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsInt()
  @IsOptional()
  categoryId?: number;

  @ApiPropertyOptional({ example: STATUS.ACTIVE })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ example: 14 })
  @IsInt()
  @IsOptional()
  defaultShelfLifeDays?: number;
}

export class CreateBarcodeDto {
  @ApiProperty({ example: 1, description: 'ID quy đổi SKU-UoM' })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  skuUomId: number;

  @ApiProperty({
    example: '4006381333931',
    description: 'Mã vạch Barcode duy nhất',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(FIELD_LENGTH.CODE)
  barcode: string;

  @ApiPropertyOptional({
    example: BARCODE_FORMAT.EAN13,
    description: 'Loại Barcode (EAN13, CODE128, QR)',
  })
  @IsString()
  @IsIn([BARCODE_FORMAT.EAN13, BARCODE_FORMAT.CODE128, BARCODE_FORMAT.QR])
  @IsOptional()
  barcodeType?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Có phải Barcode chính hay không',
  })
  @IsBoolean()
  @IsOptional()
  isPrimary?: boolean;
}
