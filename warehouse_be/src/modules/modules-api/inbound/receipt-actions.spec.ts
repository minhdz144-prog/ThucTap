import 'reflect-metadata';
import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InboundService } from './inbound.service';
import { InboundController } from './inbound.controller';
import { PERMISSION_KEY } from '../../../common/decorators/permission.decorator';
import { PERMISSION } from '../../../common/constant/permission.constant';

describe('Draft receipt actions', () => {
  const fixture = (status: string, warehouse = 2n) => {
    const tx = {
      $queryRaw: jest.fn(),
      receipts: {
        findUnique: jest.fn().mockResolvedValue({
          id: 12n,
          warehouse_id: warehouse,
          status,
          items: [],
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      receipt_lines: { deleteMany: jest.fn() },
      stock_ledger: { create: jest.fn() },
      inventory: { update: jest.fn() },
    };
    const prisma = {
      withActor: jest.fn((_actor, operation) => operation(tx)),
    } as any;
    return {
      tx,
      prisma,
      service: new InboundService(prisma, {} as any, {} as any),
    };
  };

  it('cancels a draft under the same row lock as confirmation, preserving lines and stock', async () => {
    const { service, tx, prisma } = fixture('DRAFT');
    await expect(
      service.cancelReceipt({ receiptId: 12, warehouseId: 2 }, 9n),
    ).resolves.toEqual({ receiptId: 12, status: 'CANCELLED' });
    expect(prisma.withActor).toHaveBeenCalledWith(9n, expect.any(Function));
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.receipts.findUnique.mock.invocationCallOrder[0],
    );
    expect(tx.receipts.update).toHaveBeenCalledWith({
      where: { id: 12n },
      data: { status: 'CANCELLED', updated_by: 9n },
    });
    expect(tx.receipt_lines.deleteMany).not.toHaveBeenCalled();
    expect(tx.stock_ledger.create).not.toHaveBeenCalled();
    expect(tx.inventory.update).not.toHaveBeenCalled();
  });

  it.each(['CONFIRMED', 'CANCELLED'])(
    'rejects cancellation of %s with 409 before writes',
    async (status) => {
      const { service, tx } = fixture(status);
      await expect(
        service.cancelReceipt({ receiptId: 12, warehouseId: 2 }, 9n),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.receipts.update).not.toHaveBeenCalled();
    },
  );

  it('rejects a receipt from another warehouse', async () => {
    const { service, tx } = fixture('DRAFT', 1n);
    await expect(
      service.cancelReceipt({ receiptId: 12, warehouseId: 2 }, 9n),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.receipts.update).not.toHaveBeenCalled();
  });

  it('cannot confirm a cancelled draft or write inventory movements', async () => {
    const { service, tx } = fixture('CANCELLED');
    await expect(
      service.confirmReceipt(
        { receiptId: 12, warehouseId: 2, receivedItems: [] },
        9n,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.inventory.update).not.toHaveBeenCalled();
    expect(tx.stock_ledger.create).not.toHaveBeenCalled();
  });

  it('requires RECEIVE to confirm and CREATE to cancel, and an authenticated actor', async () => {
    expect(
      Reflect.getMetadata(
        PERMISSION_KEY,
        InboundController.prototype.confirmReceipt,
      ),
    ).toBe(PERMISSION.INBOUND.RECEIVE);
    expect(
      Reflect.getMetadata(
        PERMISSION_KEY,
        InboundController.prototype.cancelReceipt,
      ),
    ).toBe(PERMISSION.INBOUND.CREATE);
    const controller = new InboundController({} as any, {} as any, {} as any);
    await expect(
      controller.cancelReceipt({ receiptId: 12, warehouseId: 2 }, {}),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
