import { VALIDATION_PATTERN } from '../../../../common/constant';
import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class CycleCountWarehouseQueryDto {
  @ApiProperty({ example: '1' })
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  warehouseId!: string;
}
