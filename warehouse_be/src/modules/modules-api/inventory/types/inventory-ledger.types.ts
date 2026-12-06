import { Prisma } from '@prisma/client';
import type { RecordStockMovementDto } from '../dto/record-stock-movement.dto';

export interface InventoryLedgerContext {
  actorId: bigint;
}

export interface InventoryLedgerRecordResult {
  ledger: Prisma.stock_ledgerGetPayload<Record<string, never>>;
  /** Null on replay because the original inventory snapshot is not stored in the ledger. */
  inventory: Prisma.inventoryGetPayload<Record<string, never>> | null;
  replayed: boolean;
}

export type InventoryLedgerTransaction = Prisma.TransactionClient;

export type NormalizedStockMovement = Omit<
  RecordStockMovementDto,
  'qtyChange'
> & { qtyChange: Prisma.Decimal };

export interface InventoryLedgerDualRecordResult {
  outResult: InventoryLedgerRecordResult;
  inResult: InventoryLedgerRecordResult;
}
