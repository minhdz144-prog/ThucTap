import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';

export interface OpeningBalanceIdentity {
  locationId: bigint;
  skuId: bigint;
  lotId: bigint | null;
  quantity: Prisma.Decimal.Value;
}

/** Resolved stock identities, independent of batch name, ordering and row splitting. */
export function openingStockFingerprint(
  rows: OpeningBalanceIdentity[],
): string {
  const balances = new Map<string, Prisma.Decimal>();
  for (const row of rows) {
    const key = `${row.locationId}:${row.skuId}:${row.lotId ?? ''}`;
    balances.set(
      key,
      (balances.get(key) ?? new Prisma.Decimal(0)).plus(row.quantity),
    );
  }
  return createHash('sha256')
    .update(
      JSON.stringify(
        [...balances]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, quantity]) => [key, quantity.toFixed(4)]),
      ),
    )
    .digest('hex');
}
