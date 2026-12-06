import { DECIMAL_LIMIT, VALIDATION_PATTERN } from '../../../../common/constant';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CycleCountEntryDto {
  @ApiProperty({ example: '301' })
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  itemId!: string;

  @ApiProperty({ example: 12.5, minimum: 0, maximum: DECIMAL_LIMIT.COUNT_MAX })
  @IsNumber({
    maxDecimalPlaces: DECIMAL_LIMIT.SCALE,
    allowInfinity: false,
    allowNaN: false,
  })
  @Min(0)
  @Max(DECIMAL_LIMIT.COUNT_MAX)
  countedQuantity!: number;
}

export class SubmitCycleCountDto {
  @ApiProperty({ example: '1' })
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  warehouseId!: string;

  @ApiProperty({ type: [CycleCountEntryDto] })
  @IsArray()
  @ArrayMinSize(0)
  @ValidateNested({ each: true })
  @Type(() => CycleCountEntryDto)
  items!: CycleCountEntryDto[];
}
