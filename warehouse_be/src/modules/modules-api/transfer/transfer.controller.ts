import { HttpStatus, SWAGGER_CONFIG } from '../../../common/constant';
import {
  ApiWorkflowResponse,
  ApiWorkflowErrors,
  WorkflowMovementDto,
} from '../operations/dto/workflow-response.dto';
import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TransferService } from './transfer.service';
import { CreateTransferRequestDto } from './dto/create-transfer-request.dto';
import { ConfirmTransferDto } from './dto/confirm-transfer.dto';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { PERMISSION } from '../../../common/constant/permission.constant';

@ApiTags('Internal Location Transfer (Điều chuyển nội bộ)')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiWorkflowErrors()
@Controller('transfer')
export class TransferController {
  constructor(private readonly transferService: TransferService) {}

  @RequirePermission(PERMISSION.TRANSFER.CREATE)
  @Post('request')
  @ApiOperation({
    summary:
      'BE-19: API Điều chuyển - Tạo yêu cầu chuyển hàng giữa các ô kệ (Sơ đồ BF_03)',
  })
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.CREATED)
  async createTransferRequest(@Body() dto: CreateTransferRequestDto) {
    const data = await this.transferService.createTransferRequest(dto);
    return responseSuccess(
      data,
      'Tạo yêu cầu điều chuyển thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.TRANSFER.EXECUTE)
  @Post('confirm')
  @ApiOperation({
    summary:
      'BE-20: API Điều chuyển - Kiểm tra tồn khả dụng & Xác nhận điều chuyển (BR-D-09)',
  })
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.CREATED)
  async confirmTransfer(@Body() dto: ConfirmTransferDto) {
    const data = await this.transferService.confirmTransfer(dto);
    return responseSuccess(
      data,
      'Xác nhận điều chuyển vị trí thành công (Ghi cặp giao dịch đối ứng)',
      HttpStatus.CREATED,
    );
  }
}
