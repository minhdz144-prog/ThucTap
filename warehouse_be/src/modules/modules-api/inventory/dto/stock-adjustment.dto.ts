import { ApiProperty } from '@nestjs/swagger';
import {
  Identifier,
  DecimalString,
} from '../../../../common/validation/numeric-contract';
import { IsString, MaxLength, MinLength } from 'class-validator';
export class AdjustmentScopeDto {
  @ApiProperty({ type: String }) @Identifier() warehouseId: string | number;
}
export class RequestStockAdjustmentDto extends AdjustmentScopeDto {
  @ApiProperty({ type: String }) @Identifier() inventoryId: string | number;
  @ApiProperty({ type: String })
  @DecimalString(4)
  countedQuantity: string | number;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(2000) reason: string;
}
