import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { CycleCountController } from './cycle-count.controller';
import { CycleCountService } from './cycle-count.service';

@Module({
  imports: [InventoryModule],
  controllers: [CycleCountController],
  providers: [CycleCountService],
  exports: [CycleCountService],
})
export class CycleCountModule {}
