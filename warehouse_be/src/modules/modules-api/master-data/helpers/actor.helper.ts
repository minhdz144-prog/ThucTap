/** Preserve the existing master-data actor resolution, including its legacy fallback. */
export function masterDataActorId(
  prisma: { currentActorId?: () => bigint },
  userId?: number,
): bigint {
  if (userId !== undefined) return BigInt(userId);
  return typeof prisma.currentActorId === 'function'
    ? prisma.currentActorId()
    : 1000n;
}
