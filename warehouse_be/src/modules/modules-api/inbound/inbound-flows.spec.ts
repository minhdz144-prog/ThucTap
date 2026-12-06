import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as XLSX from 'xlsx';
import { InboundService } from './inbound.service';
import { OpeningStockPreviewService } from './opening-stock-preview.service';

describe('Inbound flow safeguards', () => {
  it('previews an Excel row and reports invalid rows before import', async () => {
    const sheet = XLSX.utils.json_to_sheet([
      {
        skuCode: 'SKU-1',
        locationCode: 'BIN-1',
        lotNo: 'LOT-1',
        expiryDate: '2026-12-01',
        quantity: 4,
      },
      {
        skuCode: 'UNKNOWN',
        locationCode: 'BIN-1',
        lotNo: '',
        expiryDate: '',
        quantity: -2,
      },
    ]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Opening');
    const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
    const prisma = {
      warehouses: {
        findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }),
      },
      skus: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 3n,
            sku_code: 'SKU-1',
            status: 'ACTIVE',
            is_lot_tracked: true,
            is_expiry_tracked: true,
          },
        ]),
      },
      locations: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 4n, code: 'BIN-1', location_type: 'BIN', is_active: true },
          ]),
      },
    } as any;
    const service = new OpeningStockPreviewService(prisma);
    const result = await service.preview(
      {
        originalname: 'opening.xlsx',
        buffer,
        size: buffer.length,
      } as Express.Multer.File,
      1,
    );
    expect(result.canImport).toBe(false);
    expect(result.errorRows).toBe(1);
    expect(result.rows[0].item).toMatchObject({
      skuId: 3,
      locationId: 4,
      quantity: 4,
    });
    expect(result.rows[1].errors).toContain(
      'SKU không tồn tại hoặc đã vô hiệu hóa',
    );
  });

  it('persists a GRN with a unique line ID source', async () => {
    const created = {
      id: 12n,
      receipt_no: 'GRN-12',
      status: 'DRAFT',
      supplier: { id: 1n, code: 'SUP', name: 'Supplier' },
      warehouse: { id: 2n, code: 'WH', name: 'Warehouse' },
      note: null,
      created_at: new Date(),
      confirmed_at: null,
      items: [
        {
          id: 21n,
          sku_id: 3n,
          uom_id: 4n,
          expected_quantity: 5,
          received_quantity: null,
          lot_no: 'LOT-1',
          manufactured_at: null,
          expiry_date: new Date('2026-12-01'),
          note: null,
          sku: { sku_code: 'SKU', name: 'Product' },
          uom: { code: 'KG' },
        },
      ],
    };
    const tx = { receipts: { create: jest.fn().mockResolvedValue(created) } };
    const prisma = {
      suppliers: {
        findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }),
      },
      warehouses: {
        findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }),
      },
      sku_uoms: {
        findFirst: jest.fn().mockResolvedValue({
          id: 1n,
          sku: { is_lot_tracked: true, is_expiry_tracked: true },
        }),
      },
      sku_suppliers: { findFirst: jest.fn().mockResolvedValue({ id: 1n }) },
      withActor: jest.fn((_actor, operation) => operation(tx)),
    } as any;
    const service = new InboundService(prisma, {} as any, {} as any);
    const result = await service.createDraftReceipt(
      {
        supplierId: 1,
        warehouseId: 2,
        receiptNo: 'GRN-12',
        items: [
          {
            skuId: 3,
            uomId: 4,
            expectedQuantity: 5,
            lotNo: 'LOT-1',
            expiryDate: '2026-12-01',
          },
        ],
      },
      9n,
    );
    expect(result.items[0].id).toBe(21);
    expect(result.items[0].lotNo).toBe('LOT-1');
    expect(tx.receipts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          items: {
            create: [
              expect.objectContaining({
                lot_no: 'LOT-1',
                expiry_date: new Date('2026-12-01'),
              }),
            ],
          },
        }),
      }),
    );
    expect(tx.receipts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ supplier_id: 1n, warehouse_id: 2n }),
      }),
    );
  });

  it('rejects confirmation of an already confirmed GRN before stock changes', async () => {
    const tx = {
      $queryRaw: jest.fn(),
      receipts: {
        findUnique: jest.fn().mockResolvedValue({
          id: 12n,
          warehouse_id: 2n,
          status: 'CONFIRMED',
          items: [],
        }),
      },
      stock_ledger: { create: jest.fn() },
    };
    const prisma = {
      withActor: jest.fn((_actor, operation) => operation(tx)),
    } as any;
    const service = new InboundService(prisma, {} as any, {} as any);
    await expect(
      service.confirmReceipt(
        { receiptId: 12, warehouseId: 2, receivedItems: [] },
        9n,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.stock_ledger.create).not.toHaveBeenCalled();
  });

  it('uses the unique batch marker to reject concurrent duplicate opening imports', async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError(
      'duplicate batch',
      { code: 'P2002', clientVersion: '6.16.1' },
    );
    const prisma = {
      stock_ledger: { findFirst: jest.fn().mockResolvedValue(null) },
      warehouses: {
        findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }),
      },
      withActor: jest.fn().mockRejectedValue(duplicate),
    } as any;
    const service = new InboundService(prisma, {} as any, {} as any);
    await expect(
      service.importOpeningStock(
        {
          batchCode: 'BATCH-1',
          warehouseId: 1,
          items: [{ skuId: 3, quantity: 5 }],
        },
        9n,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('requires a valid Excel workbook', async () => {
    const service = new OpeningStockPreviewService({} as any);
    await expect(
      service.preview(
        {
          originalname: 'bad.csv',
          buffer: Buffer.from('x'),
          size: 1,
        } as Express.Multer.File,
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
