import { LOCATION_PURPOSE, LOCATION_TYPE } from '../../../common/constant';
import {
  minimumOutboundExpiry,
  outboundLotEligible,
  requireDeliveryDate,
} from '../operations/lot-policy';
import {
  OperationsCoreService,
  Tx,
} from '../operations/operations-core.service';

/** Shared by allocation and its read-only availability hint. */
export async function outboundStock(
  core: OperationsCoreService,
  tx: Tx,
  warehouseId: bigint,
  skuId: bigint,
  deliveryDate: Date | null | undefined,
  days: number,
) {
  const minimumExpiry = minimumOutboundExpiry(deliveryDate, new Date(), days);
  const sku = await core.sku(tx, skuId);
  const candidates = (
    await tx.inventory.findMany({
      where: {
        warehouse_id: warehouseId,
        sku_id: skuId,
        location: {
          purpose: {
            in: [LOCATION_PURPOSE.STORAGE, LOCATION_PURPOSE.NEAR_EXPIRY],
          },
          is_active: true,
          is_pickable: true,
          location_type: LOCATION_TYPE.BIN,
        },
      },
      include: { lot: true, location: true, sku: true },
    })
  ).filter((inv) => core.eligible(inv));
  const deliveryRequired =
    sku.is_expiry_tracked || candidates.some((inv) => !!inv.lot?.expiry_date);
  const records = candidates.filter((inv) =>
    outboundLotEligible(inv, minimumExpiry),
  );
  return { sku, candidates, records, minimumExpiry, deliveryRequired };
}

export function assertStockDelivery(
  stock: Awaited<ReturnType<typeof outboundStock>>,
) {
  requireDeliveryDate(stock.deliveryRequired, stock.minimumExpiry);
}
