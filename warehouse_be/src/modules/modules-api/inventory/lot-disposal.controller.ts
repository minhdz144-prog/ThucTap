import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSION, SWAGGER_CONFIG } from '../../../common/constant';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import {
  DisposeLotDto,
  LotDisposalCandidatesDto,
  LotDisposalParamDto,
} from './dto/lot-disposal.dto';
import { LotDisposalService } from './lot-disposal.service';

@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiTags('Inventory lot disposal')
@Controller('inventory/lots')
export class LotDisposalController {
  constructor(private readonly service: LotDisposalService) {}

  @Get('disposal-candidates')
  @RequirePermission(PERMISSION.INVENTORY.READ)
  @ApiOperation({
    summary: 'List near-expiry/expired balances in the authorized warehouse',
  })
  async candidates(@Query() query: LotDisposalCandidatesDto) {
    return responseSuccess(
      await this.service.candidates(query),
      'Danh sách lô cần xử lý',
    );
  }

  @Post(':lotId/disposals')
  @RequirePermission(PERMISSION.INVENTORY.DISPOSE)
  @ApiOperation({
    summary:
      'Dispose quantities of a near-expiry/expired lot with audit and idempotency',
  })
  async dispose(
    @Param() params: LotDisposalParamDto,
    @Body() dto: DisposeLotDto,
  ) {
    return responseSuccess(
      await this.service.dispose(params.lotId, dto),
      'Đã ghi nhận hủy lô',
    );
  }
}
