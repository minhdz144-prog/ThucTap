import { VALIDATION_PATTERN } from '../../../../common/constant';
import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class CycleCountIdParamDto {
  @ApiProperty({ example: '42' })
  @IsString()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  id!: string;
}
