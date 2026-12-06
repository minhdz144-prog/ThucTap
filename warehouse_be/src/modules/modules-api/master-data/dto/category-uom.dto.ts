import { STATUS, UOM_CODE, UOM_TYPE } from '../../../../common/constant';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  IsIn,
} from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'VEG', description: 'Mã danh mục nông sản' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'Rau củ quả tươi', description: 'Tên danh mục' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    example: 'Nông sản rau củ tươi sống',
    description: 'Mô tả danh mục',
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    example: STATUS.ACTIVE,
    description: 'Trạng thái (ACTIVE / INACTIVE)',
  })
  @IsString()
  @IsIn([STATUS.ACTIVE, STATUS.INACTIVE])
  @IsOptional()
  status?: string;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional({ example: 'Rau củ quả tươi cao cấp' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 'Mô tả cập nhật' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: STATUS.ACTIVE })
  @IsString()
  @IsIn([STATUS.ACTIVE, STATUS.INACTIVE])
  @IsOptional()
  status?: string;
}

export class CreateUomDto {
  @ApiProperty({ example: UOM_CODE.KG, description: 'Mã đơn vị tính' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'Kilogram', description: 'Tên đơn vị tính' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: UOM_TYPE.WEIGHT,
    description: 'Loại đơn vị (WEIGHT, PACK, VOLUME, COUNT)',
  })
  @IsString()
  @IsNotEmpty()
  uomType: string;

  @ApiPropertyOptional({ example: 4, description: 'Số chữ số thập phân' })
  @IsInt()
  @Min(0)
  @IsOptional()
  decimalScale?: number;

  @ApiPropertyOptional({ example: true, description: 'Trạng thái hoạt động' })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateUomDto {
  @ApiPropertyOptional({ example: 'Kilogram' })
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: UOM_TYPE.WEIGHT })
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  uomType?: string;

  @ApiPropertyOptional({ example: 4 })
  @IsInt()
  @Min(0)
  @IsOptional()
  decimalScale?: number;
}
