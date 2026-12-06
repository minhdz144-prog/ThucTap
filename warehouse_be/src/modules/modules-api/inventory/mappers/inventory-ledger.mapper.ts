import { Prisma } from '@prisma/client';
import { mapKeysToCamelCase } from '../../../../common/helpers/case-mapper.helper';
import { validateForPersistence } from '../../../../common/validation';
import {
  InventoryCreatePersistenceDto,
  InventoryUpdatePersistenceDto,
  MovementQuantityPersistenceDto,
  StockLedgerCreatePersistenceDto,
} from '../validation/inventory-ledger-persistence.dto';
import {
  InventoryLedgerRecordResult,
  NormalizedStockMovement,
} from '../types/inventory-ledger.types';

export const toInventoryCreateData = (
  input: Pick<
    NormalizedStockMovement,
    'warehouseId' | 'locationId' | 'skuId' | 'lotId'
  >,
  qtyAfter: Prisma.Decimal,
  actorId: bigint,
): Prisma.inventoryUncheckedCreateInput => {
  const payload = validateForPersistence(InventoryCreatePersistenceDto, {
    warehouseId: input.warehouseId,
    locationId: input.locationId,
    skuId: input.skuId,
    lotId: input.lotId ?? null,
    qtyOnHand: qtyAfter.toString(),
    actorId,
  });

  return {
    warehouse_id: payload.warehouseId,
    location_id: payload.locationId,
    sku_id: payload.skuId,
    lot_id: payload.lotId,
    qty_on_hand: toPrismaQuantity(payload.qtyOnHand),
    qty_reserved: new Prisma.Decimal(0),
    version: 0,
    created_by: payload.actorId,
    updated_by: payload.actorId,
  };
};

export const toPrismaQuantity = (
  value: number | string | Prisma.Decimal,
): Prisma.Decimal => {
  const decimal = Prisma.Decimal.isDecimal(value)
    ? (value as Prisma.Decimal)
    : new Prisma.Decimal(value);
  const payload = validateForPersistence(MovementQuantityPersistenceDto, {
    qtyChange: decimal.toString(),
  });
  return new Prisma.Decimal(payload.qtyChange);
};

export const toInventoryUpdateData = (
  qtyAfter: Prisma.Decimal,
  actorId: bigint,
): Prisma.inventoryUncheckedUpdateInput => {
  const payload = validateForPersistence(InventoryUpdatePersistenceDto, {
    qtyOnHand: qtyAfter.toString(),
    actorId,
  });

  return {
    qty_on_hand: toPrismaQuantity(payload.qtyOnHand),
    version: { increment: 1 },
    updated_by: payload.actorId,
  };
};

export const toStockLedgerCreateData = (
  input: NormalizedStockMovement,
  qtyBefore: Prisma.Decimal,
  qtyAfter: Prisma.Decimal,
  actorId: bigint,
): Prisma.stock_ledgerUncheckedCreateInput => {
  const payload = validateForPersistence(StockLedgerCreatePersistenceDto, {
    warehouseId: input.warehouseId,
    locationId: input.locationId,
    skuId: input.skuId,
    lotId: input.lotId ?? null,
    movementTypeId: input.movementTypeId,
    referenceTypeId: input.referenceTypeId,
    actorId,
    reversalOfId: input.reversalOfId ?? null,
    qtyChange: input.qtyChange.toString(),
    qtyBefore: qtyBefore.toString(),
    qtyAfter: qtyAfter.toString(),
    entryKey: input.entryKey,
    referenceId: input.referenceId,
    referenceLineId: input.referenceLineId ?? null,
    transactionGroupId: input.transactionGroupId,
    note: input.note ?? null,
  });

  return {
    entry_key: input.entryKey,
    warehouse_id: payload.warehouseId,
    location_id: payload.locationId,
    sku_id: payload.skuId,
    lot_id: payload.lotId,
    movement_type_id: payload.movementTypeId,
    reference_type_id: payload.referenceTypeId,
    reference_id: payload.referenceId,
    reference_line_id: payload.referenceLineId,
    ...(payload.transactionGroupId
      ? { transaction_group_id: payload.transactionGroupId }
      : {}),
    qty_change: toPrismaQuantity(payload.qtyChange),
    qty_before: toPrismaQuantity(payload.qtyBefore),
    qty_after: toPrismaQuantity(payload.qtyAfter),
    reversal_of_id: payload.reversalOfId,
    note: payload.note,
    created_by: payload.actorId,
  };
};

type JsonSafeValue =
  | string
  | number
  | boolean
  | null
  | JsonSafeValue[]
  | { [key: string]: JsonSafeValue };

const toJsonSafeValue = (value: unknown): JsonSafeValue => {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Prisma.Decimal.isDecimal(value)) return value.toString();
  if (Array.isArray(value)) return value.map(toJsonSafeValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [
        key,
        toJsonSafeValue(nested),
      ]),
    );
  }
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value as null | string | number | boolean;
  }
  return null;
};

export const toPublicMovementResult = (
  result: InventoryLedgerRecordResult,
): JsonSafeValue => toJsonSafeValue(mapKeysToCamelCase(result));

/** Preserves the legacy inbound response's numeric quantity contract. */
export const toLegacyQuantity = (value: Prisma.Decimal): number =>
  Number(value.toString());

/** Preserves the legacy inbound response's numeric ID contract. */
export const toLegacyId = (value: bigint): number => Number(value);
