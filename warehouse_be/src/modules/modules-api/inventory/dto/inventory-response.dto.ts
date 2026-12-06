import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class InventoryResponseDto {
  @ApiProperty({ example: '1' })
  id: string;

  @ApiProperty({ example: '1' })
  warehouseId: string;

  @ApiProperty({ example: '1024', description: 'Vị trí kho cấp BIN' })
  locationId: string;

  @ApiProperty({ example: '2001' })
  skuId: string;

  @ApiPropertyOptional({ example: '4001', description: 'ID lô hàng nếu có' })
  lotId?: string;

  @ApiProperty({ example: '120.0', description: 'Số lượng tồn vật lý thực tế' })
  qtyOnHand: string;

  @ApiProperty({ example: '20.0', description: 'Số lượng đã bị giữ chỗ' })
  qtyReserved: string;

  @ApiProperty({
    example: '100.0',
    description: 'Số lượng tồn khả dụng (qtyOnHand - qtyReserved)',
  })
  qtyAvailable: string;

  @ApiProperty({ example: 0, description: 'Optimistic locking version' })
  version: number;

  @ApiProperty({ example: '2026-09-29T10:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-09-29T10:00:00.000Z' })
  updatedAt: Date;
}
