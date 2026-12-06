import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';
import { Identifier } from '../../../../common/validation/numeric-contract';
export class OutboundScheduleDto {
  @ApiProperty({ type: String }) @Identifier() warehouseId: string | number;
  @ApiProperty() @IsDateString() deliveryDate: string;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  pickingDueAt?: string | null;
}
