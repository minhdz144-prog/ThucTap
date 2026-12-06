import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSION } from '../../../common/constant';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import {
  AdjustmentScopeDto,
  RequestStockAdjustmentDto,
} from './dto/stock-adjustment.dto';
import { StockAdjustmentService } from './stock-adjustment.service';
import { exactWire } from '../../../common/validation/numeric-contract';

@ApiBearerAuth()
@ApiTags('Stock adjustment requests')
@Controller('stock-adjustments')
export class StockAdjustmentController {
  constructor(private readonly service: StockAdjustmentService) {}
  @Get()
  @RequirePermission(PERMISSION.STOCK.READ)
  async list(@Query() query: AdjustmentScopeDto) {
    return responseSuccess(
      exactWire(await this.service.list(query.warehouseId)),
      'Danh sách yêu cầu điều chỉnh',
    );
  }
  @Post()
  @RequirePermission(PERMISSION.STOCK.ADJUST)
  async create(@Body() body: RequestStockAdjustmentDto) {
    return responseSuccess(
      exactWire(await this.service.request(body)),
      'Đã gửi yêu cầu; tồn chỉ thay đổi sau phê duyệt',
    );
  }
  @Post(':id/approve')
  @RequirePermission(PERMISSION.STOCK.APPROVE)
  async approve(@Param('id') id: string, @Body() body: AdjustmentScopeDto) {
    return responseSuccess(
      exactWire(await this.service.review(id, body.warehouseId, true)),
      'Đã duyệt và ghi ledger điều chỉnh',
    );
  }
  @Post(':id/reject')
  @RequirePermission(PERMISSION.STOCK.APPROVE)
  async reject(@Param('id') id: string, @Body() body: AdjustmentScopeDto) {
    return responseSuccess(
      exactWire(await this.service.review(id, body.warehouseId, false)),
      'Đã từ chối yêu cầu điều chỉnh',
    );
  }
}
