import { FIELD_LENGTH } from '../../../../common/constant';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsPositiveBigInt } from '../../../../common/validation';
import { IsDecimal18_4 } from '../validation/inventory-ledger-persistence.dto';

export class RecordStockMovementDto {
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  entryKey: string;

  @IsPositiveBigInt()
  warehouseId: bigint;

  @IsPositiveBigInt()
  locationId: bigint;

  @IsPositiveBigInt()
  skuId: bigint;

  @IsOptional()
  @IsPositiveBigInt()
  lotId?: bigint | null;

  @IsPositiveBigInt()
  movementTypeId: bigint;

  @IsPositiveBigInt()
  referenceTypeId: bigint;

  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  referenceId: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LENGTH.CODE)
  referenceLineId?: string | null;

  @IsOptional()
  @IsUUID()
  transactionGroupId?: string;

  @IsDecimal18_4()
  qtyChange: string;

  @IsOptional()
  @IsPositiveBigInt()
  reversalOfId?: bigint | null;

  @IsOptional()
  @IsString()
  note?: string | null;
}

export class RecordStockMovementContextDto {
  @IsPositiveBigInt()
  actorId: bigint;
}
