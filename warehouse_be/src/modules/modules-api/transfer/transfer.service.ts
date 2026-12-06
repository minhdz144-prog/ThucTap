import { MOVEMENT_KIND } from '../../../common/constant';
import { Injectable } from '@nestjs/common';
import { MovementTasksService } from '../operations/movement-tasks.service';
import { CreateTransferRequestDto } from './dto/create-transfer-request.dto';
import { ConfirmTransferDto } from './dto/confirm-transfer.dto';

@Injectable()
export class TransferService {
  constructor(private readonly movements: MovementTasksService) {}
  createTransferRequest(dto: CreateTransferRequestDto) {
    return this.movements.legacy(MOVEMENT_KIND.TRANSFER, dto, false);
  }
  confirmTransfer(dto: ConfirmTransferDto) {
    return this.movements.legacy(MOVEMENT_KIND.TRANSFER, dto, true);
  }
}
