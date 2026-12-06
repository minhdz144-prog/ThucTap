import { VALIDATION_PATTERN } from '../../../../common/constant';
import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class StartCycleCountDto {
  @ApiProperty({ example: '1', description: 'Warehouse ID' })
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  warehouseId!: string;

  @ApiProperty({
    example: '12',
    description: 'ID of a ZONE or BIN to count',
  })
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  locationId!: string;
}
