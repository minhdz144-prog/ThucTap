import { OperationsModule } from '../operations/operations.module';
import { Module } from '@nestjs/common';
import { InboundController } from './inbound.controller';
import { InboundService } from './inbound.service';
import { MasterDataModule } from '../master-data/master-data.module';
import { OpeningStockPreviewService } from './opening-stock-preview.service';
import { InventoryModule } from '../inventory/inventory.module';

@Module({
  imports: [MasterDataModule, InventoryModule, OperationsModule],
  controllers: [InboundController],
  providers: [InboundService, OpeningStockPreviewService],
  exports: [InboundService],
})
export class InboundModule {}
