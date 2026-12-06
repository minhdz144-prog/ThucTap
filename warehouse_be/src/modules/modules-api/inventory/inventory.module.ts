import { StockAdjustmentController } from './stock-adjustment.controller';
import { StockAdjustmentService } from './stock-adjustment.service';
import { Module } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { InventoryController } from './inventory.controller';
import { InventoryLedgerService } from './inventory-ledger.service';
import { LotDisposalService } from './lot-disposal.service';
import { LotDisposalController } from './lot-disposal.controller';
import { LotExpiryService } from './lot-expiry.service';
import { LotExpiryJobController } from './lot-expiry-job.controller';

@Module({
  controllers: [
    InventoryController,
    StockAdjustmentController,
    LotDisposalController,
    LotExpiryJobController,
  ],
  providers: [
    InventoryService,
    StockAdjustmentService,
    InventoryLedgerService,
    LotDisposalService,
    LotExpiryService,
  ],
  exports: [InventoryService, InventoryLedgerService],
})
export class InventoryModule {}
