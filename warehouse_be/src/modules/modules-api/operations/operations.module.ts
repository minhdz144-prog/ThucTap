import { OperationAssignmentService } from './operation-assignment.service';
import { OperationAssignmentController } from './operation-assignment.controller';
import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { MasterDataModule } from '../master-data/master-data.module';
import { OperationsCoreService } from './operations-core.service';
import { MovementTasksService } from './movement-tasks.service';
import {
  MovementTasksController,
  TransferRequestsController,
} from './movement-tasks.controller';
@Module({
  imports: [InventoryModule, MasterDataModule],
  providers: [
    OperationsCoreService,
    MovementTasksService,
    OperationAssignmentService,
  ],
  controllers: [
    MovementTasksController,
    TransferRequestsController,
    OperationAssignmentController,
  ],
  exports: [OperationsCoreService, MovementTasksService],
})
export class OperationsModule {}
