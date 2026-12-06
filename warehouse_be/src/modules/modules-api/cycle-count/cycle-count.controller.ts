import { HttpStatus, SWAGGER_CONFIG } from '../../../common/constant';
import { ListCycleCountsDto } from './dto/list-cycle-counts.dto';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { PERMISSION } from '../../../common/constant/permission.constant';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { CycleCountIdParamDto } from './dto/cycle-count-id-param.dto';
import { CycleCountWarehouseQueryDto } from './dto/cycle-count-warehouse-query.dto';
import { StartCycleCountDto } from './dto/start-cycle-count.dto';
import { SubmitCycleCountDto } from './dto/submit-cycle-count.dto';
import { CycleCountService } from './cycle-count.service';

@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiTags('Cycle Count & Stock Adjustment')
@Controller('cycle-counts')
export class CycleCountController {
  constructor(private readonly cycleCountService: CycleCountService) {}

  @RequirePermission(PERMISSION.STOCK.READ)
  @Get()
  @ApiOperation({ summary: 'Danh sách kiểm kê và hàng chờ duyệt chênh lệch' })
  async list(@Query() query: ListCycleCountsDto) {
    return responseSuccess(
      await this.cycleCountService.list(query),
      'Lấy danh sách kiểm kê',
    );
  }

  @RequirePermission(PERMISSION.STOCK.ADJUST)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hủy kiểm kê đang thực hiện và giải phóng khóa' })
  async cancel(
    @Param() params: CycleCountIdParamDto,
    @Body() dto: CycleCountWarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.cycleCountService.cancel(params.id, dto.warehouseId),
      'Đã hủy kiểm kê',
    );
  }

  @RequirePermission(PERMISSION.STOCK.ADJUST)
  @Post()
  @ApiOperation({
    summary:
      'BE-30: Start a cycle count for a zone or bin and freeze its bin locations',
  })
  async start(@Body() dto: StartCycleCountDto) {
    const data = await this.cycleCountService.start(dto);
    return responseSuccess(data, 'Cycle count started', HttpStatus.CREATED);
  }

  @RequirePermission(PERMISSION.STOCK.READ)
  @Get(':id')
  @ApiParam({ name: 'id', example: '42' })
  @ApiQuery({ type: CycleCountWarehouseQueryDto })
  @ApiOperation({ summary: 'Get a cycle count and its item snapshots' })
  async findOne(
    @Param() params: CycleCountIdParamDto,
    @Query() query: CycleCountWarehouseQueryDto,
  ) {
    const data = await this.cycleCountService.findOne(
      params.id,
      query.warehouseId,
    );
    return responseSuccess(data, 'Cycle count retrieved');
  }

  @RequirePermission(PERMISSION.STOCK.ADJUST)
  @Post(':id/submit')
  @ApiParam({ name: 'id', example: '42' })
  @ApiOperation({
    summary:
      'BE-31: Record physical quantities, calculate variances, and create a pending adjustment when needed',
  })
  async submit(
    @Param() params: CycleCountIdParamDto,
    @Body() dto: SubmitCycleCountDto,
  ) {
    const data = await this.cycleCountService.submit(params.id, dto);
    return responseSuccess(data, 'Cycle count submitted');
  }

  @RequirePermission(PERMISSION.STOCK.APPROVE)
  @Post(':id/approve')
  @ApiParam({ name: 'id', example: '42' })
  @ApiOperation({
    summary:
      'BE-32: Approve cycle count adjustment and balance stock ledger (ADJUST_IN / ADJUST_OUT)',
  })
  async approve(@Param() params: CycleCountIdParamDto) {
    const data = await this.cycleCountService.approve(params.id);
    return responseSuccess(data, 'Cycle count adjustment approved');
  }

  @RequirePermission(PERMISSION.STOCK.APPROVE)
  @Post(':id/reject')
  @ApiParam({ name: 'id', example: '42' })
  @ApiOperation({
    summary: 'Reject cycle count adjustment and release frozen locations',
  })
  async reject(@Param() params: CycleCountIdParamDto) {
    const data = await this.cycleCountService.reject(params.id);
    return responseSuccess(data, 'Cycle count adjustment rejected');
  }
}
