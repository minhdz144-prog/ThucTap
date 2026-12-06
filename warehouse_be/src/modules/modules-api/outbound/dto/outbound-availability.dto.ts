import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Identifier } from '../../../../common/validation/numeric-contract';

export class OutboundAvailabilityDto {
  @ApiProperty({ type: String }) @Identifier() warehouseId: string;
  @ApiProperty({ type: String }) @Identifier() skuId: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() deliveryDate?: string;
  @ApiPropertyOptional({ minimum: 0, maximum: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  minimumShelfLifeDays?: number;
}
