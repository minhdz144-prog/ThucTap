import { ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { OperationQueryDto } from '../../operations/dto/operation-query.dto';

// Only list endpoints support an aggregate scope; document actions still require a warehouse.
const BooleanQuery = () =>
  Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );
export class OutboundListQueryDto extends OmitType(OperationQueryDto, [
  'warehouseId',
] as const) {
  @ApiPropertyOptional({ enum: ['created', 'pickingDue'] })
  @IsOptional()
  @IsIn(['created', 'pickingDue'])
  sort?: 'created' | 'pickingDue';
  @ApiPropertyOptional()
  @IsOptional()
  @BooleanQuery()
  @IsBoolean()
  onlyMine?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @BooleanQuery()
  @IsBoolean()
  overdue?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @BooleanQuery()
  @IsBoolean()
  activeOnly?: boolean;
  @ApiPropertyOptional({
    description: 'Omit to list the authorized warehouse scope',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  warehouseId?: number;

  @ApiPropertyOptional({
    description: 'Only orders with dispatched stock eligible for returns',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  returnable?: boolean;
}
