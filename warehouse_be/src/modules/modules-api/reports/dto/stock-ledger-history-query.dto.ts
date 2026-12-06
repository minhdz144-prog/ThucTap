import {
  LEDGER_TRANSACTION_TYPE,
  MOVEMENT_TYPE,
  PAGINATION,
  REFERENCE_TYPE,
} from '../../../../common/constant';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Min,
  IsDateString,
  IsIn,
  Max,
} from 'class-validator';

export class StockLedgerHistoryQueryDto {
  @ApiPropertyOptional({
    enum: [LEDGER_TRANSACTION_TYPE.RETURN],
    description: 'RETURN trả danh sách phiếu đã nhóm',
  })
  @IsOptional()
  @IsIn([LEDGER_TRANSACTION_TYPE.RETURN])
  transactionType?: typeof LEDGER_TRANSACTION_TYPE.RETURN;

  @ApiPropertyOptional({
    example: 1,
    description: 'Bỏ trống để xem các kho được cấp quyền',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  warehouseId?: number;

  @ApiPropertyOptional({ example: 1, description: 'ID sản phẩm SKU' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  skuId?: number;

  @ApiPropertyOptional({ example: 1, description: 'ID lô hàng Lot' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  lotId?: number;

  @ApiPropertyOptional({ example: 4, description: 'ID vị trí ô kệ Location' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  locationId?: number;

  @ApiPropertyOptional({
    example: MOVEMENT_TYPE.PICK_OUT,
    description:
      'Mã loại biến động (RECEIPT, INIT, PICK_OUT, SHIP, RETURN_IN, ...)',
  })
  @IsOptional()
  @IsString()
  movementTypeCode?: string;

  @ApiPropertyOptional({
    example: REFERENCE_TYPE.OUTBOUND,
    description:
      'Mã loại chứng từ (SO, RECEIPT, OUTBOUND, CUSTOMER_RETURN, ...)',
  })
  @IsOptional()
  @IsString()
  referenceTypeCode?: string;

  @ApiPropertyOptional({
    example: 'SO-TEST-123',
    description: 'Số chứng từ tham chiếu (orderNo, receiptNo, ...)',
  })
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiPropertyOptional({
    example: '2026-10-01T00:00:00.000Z',
    description: 'Từ ngày (ISO date string)',
  })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional({
    example: '2026-10-31T23:59:59.999Z',
    description: 'Đến ngày (ISO date string)',
  })
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiPropertyOptional({
    example: 'TOMATO',
    description: 'Từ khóa tìm kiếm (Mã đơn, SKU, Mã thẻ kho, Ghi chú)',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    example: PAGINATION.FIRST_PAGE,
    default: PAGINATION.FIRST_PAGE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  page?: number = PAGINATION.FIRST_PAGE;

  @ApiPropertyOptional({
    example: PAGINATION.DEFAULT_PAGE_SIZE,
    default: PAGINATION.DEFAULT_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PAGINATION.FIRST_PAGE)
  @Max(PAGINATION.MAX_PAGE_SIZE)
  limit?: number = PAGINATION.DEFAULT_PAGE_SIZE;
}
