import { OutboundReturnsService } from './outbound-returns.service';
import { OutboundReturnsController } from './outbound-returns.controller';
import { OperationsModule } from '../operations/operations.module';
import { Module } from '@nestjs/common';
import { OutboundController } from './outbound.controller';
import { OutboundService } from './outbound.service';
import { MasterDataModule } from '../master-data/master-data.module';

@Module({
  imports: [MasterDataModule, OperationsModule],
  controllers: [OutboundController, OutboundReturnsController],
  providers: [OutboundService, OutboundReturnsService],
  exports: [OutboundService, OutboundReturnsService],
})
export class OutboundModule {}
