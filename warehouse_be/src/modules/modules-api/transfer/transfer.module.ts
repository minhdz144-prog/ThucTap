import { OperationsModule } from '../operations/operations.module';
import { Module } from '@nestjs/common';
import { TransferService } from './transfer.service';
import { TransferController } from './transfer.controller';
import { MasterDataModule } from '../master-data/master-data.module';

@Module({
  imports: [MasterDataModule, OperationsModule],
  controllers: [TransferController],
  providers: [TransferService],
  exports: [TransferService],
})
export class TransferModule {}
