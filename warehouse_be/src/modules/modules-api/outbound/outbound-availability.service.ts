import { Prisma } from '@prisma/client';
import { minimumShelfLifeDays } from '../operations/lot-policy';
import { OperationsCoreService } from '../operations/operations-core.service';
import { outboundStock } from './outbound-stock-policy';
import { OutboundAvailabilityDto } from './dto/outbound-availability.dto';

export class OutboundAvailabilityService {
  constructor(private readonly core: OperationsCoreService) {}

  async get(query: OutboundAvailabilityDto) {
    const warehouseId = BigInt(query.warehouseId),
      skuId = BigInt(query.skuId);
    await this.core.warehouse(this.core.prisma, warehouseId);
    const days = query.minimumShelfLifeDays ?? minimumShelfLifeDays();
    const stock = await outboundStock(
      this.core,
      this.core.prisma,
      warehouseId,
      skuId,
      query.deliveryDate ? new Date(query.deliveryDate) : null,
      days,
    );
    const unit = await this.core.prisma.sku_uoms.findFirst({
      where: { sku_id: skuId, is_base: true, is_active: true },
      include: { uom: true },
    });
    const available = stock.records.reduce(
      (total, row) =>
        total.plus(
          Prisma.Decimal.max(0, row.qty_on_hand.minus(row.qty_reserved)),
        ),
      new Prisma.Decimal(0),
    );
    return {
      warehouseId: query.warehouseId,
      skuId: query.skuId,
      availableBase:
        stock.deliveryRequired && !query.deliveryDate
          ? null
          : available.toFixed(4),
      baseUom: unit?.uom.code ?? null,
      deliveryDateRequired: stock.deliveryRequired && !query.deliveryDate,
      minimumShelfLifeDays: days,
      asOf: new Date().toISOString(),
    };
  }
}
