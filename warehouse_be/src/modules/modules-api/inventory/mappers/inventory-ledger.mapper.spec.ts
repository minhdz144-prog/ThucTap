import { Prisma } from '@prisma/client';
import {
  toInventoryCreateData,
  toInventoryUpdateData,
  toPublicMovementResult,
  toStockLedgerCreateData,
} from './inventory-ledger.mapper';
import { RecordStockMovementDto } from '../dto/record-stock-movement.dto';
import { InventoryLedgerRecordResult } from '../types/inventory-ledger.types';

describe('Inventory ledger mapper', () => {
  const input: RecordStockMovementDto = {
    entryKey: 'RECEIPT:batch-1:line-1:IN',
    warehouseId: 1n,
    locationId: 2n,
    skuId: 3n,
    lotId: null,
    movementTypeId: 4n,
    referenceTypeId: 5n,
    referenceId: 'GRN-1',
    referenceLineId: '1',
    transactionGroupId: 'd7b8e4bb-4bad-4c6f-9d8f-4c9ef80b8c3b',
    qtyChange: '0.3',
    reversalOfId: null,
    note: null,
  };

  it('maps only whitelisted fields and does not mutate the input', () => {
    const original = { ...input };
    const data = toInventoryCreateData(input, new Prisma.Decimal('0.3'), 99n);

    expect(data).toEqual({
      warehouse_id: 1n,
      location_id: 2n,
      sku_id: 3n,
      lot_id: null,
      qty_on_hand: new Prisma.Decimal('0.3'),
      qty_reserved: new Prisma.Decimal(0),
      version: 0,
      created_by: 99n,
      updated_by: 99n,
    });
    expect('qty_available' in data).toBe(false);
    expect(input).toEqual(original);
  });

  it('increments version and updates only physical quantity and update actor', () => {
    expect(toInventoryUpdateData(new Prisma.Decimal('2.5'), 99n)).toEqual({
      qty_on_hand: new Prisma.Decimal('2.5'),
      version: { increment: 1 },
      updated_by: 99n,
    });
  });

  it('maps the ledger create payload without audit update fields', () => {
    const data = toStockLedgerCreateData(
      { ...input, qtyChange: new Prisma.Decimal(input.qtyChange) },
      new Prisma.Decimal('0'),
      new Prisma.Decimal('0.3'),
      99n,
    );

    expect(data).toMatchObject({
      entry_key: input.entryKey,
      warehouse_id: 1n,
      location_id: 2n,
      sku_id: 3n,
      lot_id: null,
      movement_type_id: 4n,
      reference_type_id: 5n,
      reference_id: 'GRN-1',
      reference_line_id: '1',
      transaction_group_id: input.transactionGroupId,
      qty_change: new Prisma.Decimal('0.3'),
      qty_before: new Prisma.Decimal('0'),
      qty_after: new Prisma.Decimal('0.3'),
      created_by: 99n,
    });
    expect('updated_by' in data).toBe(false);
    expect('updated_at' in data).toBe(false);
  });

  it('converts nested keys and JSON values without losing large IDs', () => {
    const largeId = 9007199254740993n;
    const ledger = {
      id: largeId,
      entry_key: 'entry-1',
      warehouse_id: largeId,
      location_id: 2n,
      sku_id: 3n,
      lot_id: null,
      movement_type_id: 4n,
      reference_type_id: 5n,
      reference_id: 'GRN-1',
      reference_line_id: '1',
      transaction_group_id: 'd7b8e4bb-4bad-4c6f-9d8f-4c9ef80b8c3b',
      qty_change: new Prisma.Decimal('0.3'),
      qty_before: new Prisma.Decimal('0'),
      qty_after: new Prisma.Decimal('0.3'),
      reversal_of_id: null,
      note: null,
      created_at: new Date('2026-10-05T00:00:00.000Z'),
      created_by: largeId,
    } as Prisma.stock_ledgerGetPayload<Record<string, never>>;
    const originalCreatedAt = ledger.created_at;
    const result: InventoryLedgerRecordResult = {
      ledger,
      inventory: null,
      replayed: false,
    };

    expect(toPublicMovementResult(result)).toMatchObject({
      ledger: {
        id: '9007199254740993',
        warehouseId: '9007199254740993',
        qtyChange: '0.3',
        createdAt: '2026-10-05T00:00:00.000Z',
        createdBy: '9007199254740993',
      },
      inventory: null,
      replayed: false,
    });
    expect(ledger.created_at).toBe(originalCreatedAt);
    expect(Object.prototype.hasOwnProperty.call(ledger, 'warehouse_id')).toBe(
      true,
    );
  });
});
