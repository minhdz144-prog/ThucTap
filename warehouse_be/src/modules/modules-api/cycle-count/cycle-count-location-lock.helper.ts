import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/**
 * Serializes inventory writers with cycle-count creation and submission. Every
 * transaction that changes inventory in a location must use this helper before
 * reading or writing its inventory rows.
 */
export async function lockAndAssertLocationsAvailable(
  tx: Prisma.TransactionClient,
  locationIds: bigint[],
  approvedCycleCountId?: bigint,
): Promise<void> {
  const sortedIds = [...new Set(locationIds.map(String))]
    .map(BigInt)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));

  if (sortedIds.length === 0) return;

  // Acquire warehouse locks before any location lock. This also serializes
  // multi-line writers that encounter locations in different orders.
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(hashtextextended('wms-operations:' || warehouse_id::text, 0))::text
    FROM (SELECT DISTINCT warehouse_id FROM "public"."locations"
          WHERE id IN (${Prisma.join(sortedIds)}) ORDER BY warehouse_id) warehouses
  `;

  await tx.$queryRaw`
    SELECT id
    FROM "public"."locations"
    WHERE id IN (${Prisma.join(sortedIds)})
    ORDER BY id
    FOR UPDATE
  `;

  const lockedLocations = await tx.cycle_count_location_locks.findMany({
    where: {
      location_id: { in: sortedIds },
      ...(approvedCycleCountId
        ? { cycle_count_id: { not: approvedCycleCountId } }
        : {}),
    },
    select: { location_id: true },
  });

  if (lockedLocations.length > 0) {
    throw new ConflictException(
      `Inventory is frozen by an active cycle count for location(s): ${lockedLocations
        .map(({ location_id }) => location_id.toString())
        .join(', ')}`,
    );
  }
}
