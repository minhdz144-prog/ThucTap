import { UOM_CODE } from '../../../common/constant';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** Call after acquiring the bin lock. All physical stock writers share this check. */
export async function assertBinCapacity(
  tx: Prisma.TransactionClient,
  locationId: bigint,
  skuId: bigint,
  incoming: Prisma.Decimal,
): Promise<void> {
  const location = await tx.locations.findUnique({ where: { id: locationId } });
  if (!location) throw new BadRequestException('Ô chứa không tồn tại');
  if (incoming.isPositive() && location.can_store === false)
    throw new BadRequestException(
      `Ô ${location.code} không cho phép lưu trữ hàng`,
    );
  if (location.max_weight == null && location.max_volume == null) return;
  const stock = await tx.inventory.findMany({
    where: { location_id: locationId, qty_on_hand: { gt: 0 } },
    include: {
      sku: {
        include: {
          sku_uoms: {
            where: { is_base: true, is_active: true },
            include: { uom: true },
          },
        },
      },
    },
  });
  const incomingSku = await tx.skus.findUniqueOrThrow({
    where: { id: skuId },
    include: {
      sku_uoms: {
        where: { is_base: true, is_active: true },
        include: { uom: true },
      },
    },
  });
  type DimensionedSku = typeof incomingSku;
  const dimension = (sku: DimensionedSku, weight: boolean) => {
    if (!weight) return sku.volume_per_base_unit;
    const unit = sku.sku_uoms[0]?.uom.code;
    return (
      sku.weight_per_base_unit ??
      (unit === UOM_CODE.KG
        ? new Prisma.Decimal(1)
        : unit === UOM_CODE.G
          ? new Prisma.Decimal('0.001')
          : null)
    );
  };
  for (const [weight, limit] of [
    [true, location.max_weight],
    [false, location.max_volume],
  ] as const) {
    if (limit === null) continue;
    const unit = weight ? 'kg' : 'm³';
    const incomingDimension = dimension(incomingSku, weight);
    if (incomingDimension === null)
      throw new BadRequestException(
        `SKU ${incomingSku.sku_code} chưa có ${weight ? 'khối lượng' : 'thể tích'} mỗi đơn vị cơ sở; không thể kiểm tra sức chứa ô ${location.code}`,
      );
    let occupied = new Prisma.Decimal(0);
    for (const row of stock) {
      const value = dimension(row.sku, weight);
      if (value === null)
        throw new BadRequestException(
          `Chưa đủ thông số SKU ${row.sku.sku_code} để kiểm tra sức chứa ô ${location.code}`,
        );
      occupied = occupied.plus(row.qty_on_hand.mul(value));
    }
    const after = occupied.plus(incoming.mul(incomingDimension));
    if (after.gt(limit))
      throw new BadRequestException(
        `Ô ${location.code} vượt sức chứa: ${after} ${unit}, tối đa ${limit} ${unit}`,
      );
  }
}
