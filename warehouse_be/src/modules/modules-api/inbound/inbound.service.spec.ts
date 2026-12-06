import { Prisma } from '@prisma/client';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import { InventoryLedgerService } from '../inventory/inventory-ledger.service';
import { RecordStockMovementDto } from '../inventory/dto/record-stock-movement.dto';
import { InventoryLedgerTransaction } from '../inventory/types/inventory-ledger.types';
import { UomConversionService } from '../master-data/services/uom-conversion.service';
import { InboundService } from './inbound.service';
import { ImportOpeningStockDto } from './dto/opening-stock.dto';
import { ConfirmReceiptDto } from './dto/confirm-receipt.dto';

const movementGroupId = 'd7b8e4bb-4bad-4c6f-9d8f-4c9ef80b8c3b';

const makeLedger = (
  entryKey: string,
  groupId: string,
  qtyChange: string,
  qtyAfter: string,
): Prisma.stock_ledgerGetPayload<Record<string, never>> =>
  ({
    id: entryKey.endsWith('OUT') ? 10n : 11n,
    transaction_group_id: groupId,
    entry_key: entryKey,
    warehouse_id: 1n,
    location_id: entryKey.endsWith('OUT') ? 2n : 3n,
    sku_id: 4n,
    lot_id: null,
    movement_type_id: entryKey.endsWith('OUT') ? 5n : 6n,
    reference_type_id: 7n,
    reference_id: 'PA-001',
    reference_line_id: '1',
    qty_change: new Prisma.Decimal(qtyChange),
    qty_before: new Prisma.Decimal('0'),
    qty_after: new Prisma.Decimal(qtyAfter),
    reversal_of_id: null,
    note: null,
    created_at: new Date('2026-10-05T00:00:00.000Z'),
    created_by: 8n,
  }) as Prisma.stock_ledgerGetPayload<Record<string, never>>;

describe('InboundService ledger delegation', () => {
  const actorId = 9007199254740993n;

  it('records opening stock through the caller transaction with a stable line key', async () => {
    const txMocks = {
      operation_assignments: { findUnique: jest.fn().mockResolvedValue(null) },
      $queryRaw: jest.fn(async () => [] as unknown),
      cycle_count_location_locks: {
        findMany: jest.fn(async () => [] as unknown[]),
      },
      stock_ledger: { findFirst: jest.fn(async () => null as unknown) },
      opening_stock_batches: {
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn(async () => ({ id: 1n }) as unknown),
      },
      warehouses: {
        findUnique: jest.fn(
          async () => ({ id: 1n, status: 'ACTIVE' }) as unknown,
        ),
      },
      reference_types: {
        upsert: jest.fn(async () => ({ id: 7n }) as unknown),
      },
      movement_types: {
        upsert: jest.fn(async () => ({ id: 8n }) as unknown),
      },
      skus: {
        findUnique: jest.fn(
          async () =>
            ({
              id: 4n,
              sku_code: 'SKU-01',
              status: 'ACTIVE',
              is_lot_tracked: false,
            }) as unknown,
        ),
      },
      locations: {
        findUnique: jest.fn(
          async () =>
            ({
              id: 2n,
              warehouse_id: 1n,
              location_type: 'BIN',
              purpose: 'RECV',
              is_active: true,
            }) as unknown,
        ),
      },
    };
    const tx = txMocks as unknown as InventoryLedgerTransaction;
    const withActor = jest.fn(
      async (
        passedActorId: bigint,
        operation: (
          transaction: InventoryLedgerTransaction,
        ) => Promise<unknown>,
      ) => {
        expect(passedActorId).toBe(actorId);
        return operation(tx);
      },
    );
    const recordMovementInTransaction = jest.fn(
      async (
        passedTx: InventoryLedgerTransaction,
        input: RecordStockMovementDto,
        context: { actorId: bigint },
      ) => {
        expect(passedTx).toBe(tx);
        expect(context.actorId).toBe(actorId);
        return {
          ledger: makeLedger(
            input.entryKey,
            movementGroupId,
            input.qtyChange,
            '0.3',
          ),
          inventory: null,
          replayed: false,
        };
      },
    );
    const service = new InboundService(
      { withActor } as unknown as PrismaService,
      {} as UomConversionService,
      { recordMovementInTransaction } as unknown as InventoryLedgerService,
    );
    const dto: ImportOpeningStockDto = {
      batchCode: 'BATCH-01',
      warehouseId: 1,
      items: [
        {
          skuId: 4,
          locationId: 2,
          lotNo: 'LOT-01',
          quantity: 0.3,
        },
      ],
    };

    const result = await service.importOpeningStock(dto, actorId);

    expect(withActor).toHaveBeenCalledTimes(1);
    expect(recordMovementInTransaction).toHaveBeenCalledTimes(1);
    expect(recordMovementInTransaction.mock.calls[0]?.[1]).toMatchObject({
      warehouseId: 1n,
      locationId: 2n,
      skuId: 4n,
      lotId: null,
      movementTypeId: 8n,
      referenceTypeId: 7n,
      referenceId: 'BATCH-01',
      referenceLineId: '1',
      qtyChange: '0.3',
    });
    expect(recordMovementInTransaction.mock.calls[0]?.[1].entryKey).toMatch(
      /^opening_stock:[a-f0-9]{64}$/,
    );
    expect(result).toMatchObject({
      batchCode: 'BATCH-01',
      totalItemsImported: 1,
      items: [{ qtyOnHandAfter: 0.3 }],
    });
  });

  it('converts receipt quantity in the same transaction before recording the movement', async () => {
    const txMocks = {
      operation_assignments: { findUnique: jest.fn().mockResolvedValue(null) },
      $queryRaw: jest.fn(async () => [] as unknown),
      cycle_count_location_locks: {
        findMany: jest.fn(async () => [] as unknown[]),
      },
      receipts: {
        findUnique: jest.fn(
          async () =>
            ({
              id: 12n,
              warehouse_id: 1n,
              status: 'DRAFT',
              items: [{ id: 1n, sku_id: 4n, uom_id: 6n }],
            }) as unknown,
        ),
        update: jest.fn(async () => ({ id: 12n }) as unknown),
      },
      receipt_lines: {
        update: jest.fn(async () => ({ id: 1n }) as unknown),
      },
      reference_types: {
        upsert: jest.fn(async () => ({ id: 7n }) as unknown),
      },
      movement_types: {
        upsert: jest.fn(async () => ({ id: 8n }) as unknown),
      },
      skus: {
        findUnique: jest.fn(
          async () => ({ id: 4n, is_lot_tracked: false }) as unknown,
        ),
      },
      locations: {
        findUnique: jest.fn(
          async () =>
            ({
              id: 2n,
              warehouse_id: 1n,
              location_type: 'BIN',
              purpose: 'RECV',
              is_active: true,
            }) as unknown,
        ),
      },
    };
    const tx = txMocks as unknown as InventoryLedgerTransaction;
    const withActor = jest.fn(
      async (
        _actorId: bigint,
        operation: (
          transaction: InventoryLedgerTransaction,
        ) => Promise<unknown>,
      ) => operation(tx),
    );
    const convertToBaseQuantity = jest.fn(
      async (
        _skuId: number | bigint,
        _uomId: number | bigint,
        _quantity: number,
        passedTx?: Prisma.TransactionClient,
      ) => {
        expect(passedTx).toBe(tx);
        return { baseQuantity: 0.3 };
      },
    );
    const recordMovementInTransaction = jest.fn(
      async (
        passedTx: InventoryLedgerTransaction,
        input: RecordStockMovementDto,
        context: { actorId: bigint },
      ) => {
        expect(passedTx).toBe(tx);
        expect(context.actorId).toBe(actorId);
        return {
          ledger: makeLedger(
            input.entryKey,
            movementGroupId,
            input.qtyChange,
            '0.3',
          ),
          inventory: null,
          replayed: false,
        };
      },
    );
    const service = new InboundService(
      { withActor } as unknown as PrismaService,
      { convertToBaseQuantity } as unknown as UomConversionService,
      { recordMovementInTransaction } as unknown as InventoryLedgerService,
    );
    const dto: ConfirmReceiptDto = {
      receiptId: 12,
      warehouseId: 1,
      receivedItems: [
        {
          lineId: 1,
          skuId: 4,
          uomId: 6,
          receivedQuantity: 0.1,
          lotNo: 'LOT-01',
          locationId: 2,
        },
      ],
    };

    const result = await service.confirmReceipt(dto, actorId);

    expect(withActor).toHaveBeenCalledTimes(1);
    expect(convertToBaseQuantity).toHaveBeenCalledWith(4, 6, 0.1, tx);
    expect(recordMovementInTransaction).toHaveBeenCalledTimes(1);
    expect(recordMovementInTransaction.mock.calls[0]?.[1]).toMatchObject({
      warehouseId: 1n,
      locationId: 2n,
      skuId: 4n,
      referenceId: 'GRN-12',
      referenceLineId: '1',
      qtyChange: '0.3',
    });
    expect(result).toMatchObject({
      receiptId: 12,
      status: 'CONFIRMED',
      totalItemsConfirmed: 1,
      items: [{ baseQuantity: 0.3, qtyOnHandAtRecv: 0.3 }],
    });
  });
});
