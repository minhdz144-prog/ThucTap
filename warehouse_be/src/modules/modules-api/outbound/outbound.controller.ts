import { OutboundAvailabilityDto } from './dto/outbound-availability.dto';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { HttpStatus, SWAGGER_CONFIG } from '../../../common/constant';
import { PERMISSION } from '../../../common/constant/permission.constant';
import {
  RequirePermission,
  RequirePermissions,
} from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { WarehouseQueryDto } from '../operations/dto/operation-query.dto';
import {
  ApiWorkflowErrors,
  ApiWorkflowResponse,
  WorkflowAllocationDto,
  WorkflowHoldDto,
  WorkflowOrderDto,
  WorkflowPackageDto,
  WorkflowPickTaskDto,
  WorkflowPlanDto,
  WorkflowShortageDto,
  WorkflowShortageLineDto,
  WorkflowWeightDto,
} from '../operations/dto/workflow-response.dto';
import { AllocateOutboundDto } from './dto/allocate-outbound.dto';
import { CatchWeightDto } from './dto/catch-weight.dto';
import { ConfirmPickDto } from './dto/confirm-pick.dto';
import { CreateOutboundOrderDto } from './dto/create-outbound-order.dto';
import { CreatePickTaskDto } from './dto/create-pick-task.dto';
import {
  DispatchHistoryQueryDto,
  DispatchOutboundDto,
} from './dto/dispatch-outbound.dto';
import { OutboundScheduleDto } from './dto/outbound-schedule.dto';
import { HandleShortageDto } from './dto/handle-shortage.dto';
import { OutboundListQueryDto } from './dto/outbound-list-query.dto';
import { PackOutboundDto } from './dto/pack-outbound.dto';
import { ReceiveReturnDto } from './dto/receive-return.dto';
import { ReserveOutboundDto } from './dto/reserve-outbound.dto';
import { ShipOutboundDto } from './dto/ship-outbound.dto';
import { OutboundService } from './outbound.service';

@ApiTags('Outbound & Returns (Xuất kho & Trả hàng)')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiWorkflowErrors()
@Controller('outbound')
export class OutboundController {
  constructor(private readonly outboundService: OutboundService) {}

  @RequirePermissions(
    PERMISSION.OUTBOUND.READ,
    PERMISSION.INVENTORY.READ,
    PERMISSION.SKU.READ,
  )
  @Get('availability')
  @ApiOperation({
    summary:
      'Tồn có thể phân bổ theo chính sách lô hiện tại; chỉ đọc, không giữ tồn',
  })
  async availability(@Query() query: OutboundAvailabilityDto) {
    return responseSuccess(
      await this.outboundService.availability(query),
      'Tồn tham khảo trước phân bổ',
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.SHIP)
  @Post('dispatches')
  @HttpCode(HttpStatus.OK)
  async dispatch(@Body() dto: DispatchOutboundDto) {
    return responseSuccess(
      await this.outboundService.dispatch(dto),
      'Đã bàn giao các kiện được chọn',
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('orders/:id/dispatches')
  async dispatchHistory(
    @Param('id') id: string,
    @Query() query: DispatchHistoryQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.dispatchHistory(id, query),
      'Lịch sử bàn giao',
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.CREATE)
  @Post('orders')
  @ApiOperation({
    summary:
      'BE-21: API Xuất hàng - Tạo Đơn hàng xuất kho (Sales Order / Outbound)',
  })
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.CREATED)
  async createOutboundOrder(@Body() dto: CreateOutboundOrderDto) {
    const data = await this.outboundService.createOutboundOrder(dto);
    return responseSuccess(
      data,
      'Tạo đơn hàng xuất kho thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.ALLOCATE)
  @Post('allocate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'BE-22: API Xuất hàng - Thuật toán Tự động cấp phát tồn theo FEFO',
  })
  @ApiWorkflowResponse(WorkflowPlanDto, HttpStatus.OK)
  async allocateOutboundFEFO(@Body() dto: AllocateOutboundDto) {
    const data = await this.outboundService.allocateOutboundFEFO(dto);
    return responseSuccess(
      data,
      'Cấp phát tồn kho theo FEFO thành công',
      HttpStatus.OK,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.RESERVE)
  @Post('reserve')
  @ApiOperation({
    summary:
      'BE-23: API Xuất hàng - Giữ chỗ tồn kho (Stock Reservation) chi tiết (BR-D-06, BR-D-07)',
  })
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.CREATED)
  async reserveOutbound(@Body() dto: ReserveOutboundDto) {
    const data = await this.outboundService.reserveOutbound(dto);
    return responseSuccess(
      data,
      'Giữ chỗ tồn kho cho đơn xuất thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.CREATE)
  @Post('handle-shortage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'BE-24: API Xuất hàng - Xử lý thiếu hàng (Short ship, Đổi hàng, Giao bù)',
  })
  @ApiWorkflowResponse(WorkflowShortageDto, HttpStatus.OK)
  async handleShortage(@Body() dto: HandleShortageDto) {
    const data = await this.outboundService.handleShortage(dto);
    return responseSuccess(
      data,
      'Xử lý phương án thiếu hàng thành công',
      HttpStatus.OK,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.PICK)
  @Post('pick-tasks')
  @ApiOperation({
    summary:
      'BE-25: API Xuất hàng - Tạo lệnh Lấy hàng (Pick Task) theo lộ trình tối ưu',
  })
  @ApiWorkflowResponse(WorkflowPickTaskDto, HttpStatus.CREATED)
  async createPickTask(@Body() dto: CreatePickTaskDto) {
    const data = await this.outboundService.createPickTask(dto);
    return responseSuccess(
      data,
      'Tạo lệnh lấy hàng tối ưu lộ trình thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.PICK)
  @Post('confirm-pick')
  @ApiOperation({
    summary:
      'BE-26: API Xuất hàng - Xác nhận lấy hàng & Chuyển sang khu chờ xuất STAGING',
  })
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.CREATED)
  async confirmPick(@Body() dto: ConfirmPickDto) {
    const data = await this.outboundService.confirmPick(dto);
    return responseSuccess(
      data,
      'Xác nhận lấy hàng và chuyển sang khu STAGING thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.PICK)
  @Post('catch-weight')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'BE-27: API Xuất hàng - Ghi nhận Cân thực tế nông sản (Catch Weight)',
  })
  @ApiWorkflowResponse(WorkflowWeightDto, HttpStatus.OK)
  async recordCatchWeight(@Body() dto: CatchWeightDto) {
    const data = await this.outboundService.recordCatchWeight(dto);
    return responseSuccess(
      data,
      'Ghi nhận cân thực tế nông sản thành công',
      HttpStatus.OK,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.SHIP)
  @Post('ship')
  @ApiOperation({
    summary:
      'BE-28: API Xuất hàng - Đóng gói đơn hàng & Xác nhận bàn giao vận chuyển',
  })
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.CREATED)
  async shipOutbound(@Body() dto: ShipOutboundDto) {
    const data = await this.outboundService.shipOutbound(dto);
    return responseSuccess(
      data,
      'Đóng gói và xác nhận bàn giao vận chuyển xuất kho thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.RETURN)
  @Post('returns')
  @ApiOperation({
    summary:
      'BE-29: API Trả hàng - Tiếp nhận hàng trả & Phân loại QC / Bán lại / Hủy',
  })
  async receiveReturn(@Body() dto: ReceiveReturnDto) {
    const data = await this.outboundService.receiveReturn(dto);
    return responseSuccess(
      data,
      'Tiếp nhận và phân loại hàng trả lại thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('orders')
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.OK, 'list')
  async listOrders(@Query() query: OutboundListQueryDto) {
    return responseSuccess(
      await this.outboundService.listOrders(query),
      'Danh sách đơn xuất',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('orders/:id')
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.OK)
  async getOrder(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.getOrder(id, query.warehouseId),
      'Chi tiết đơn xuất',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.CREATE)
  @Patch('orders/:id')
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.OK)
  async editOrder(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateOutboundOrderDto,
  ) {
    return responseSuccess(
      await this.outboundService.editOrder(id, dto),
      'Đã sửa đơn xuất',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.CREATE)
  @Patch('orders/:id/schedule')
  async updateSchedule(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: OutboundScheduleDto,
  ) {
    return responseSuccess(
      await this.outboundService.updateSchedule(id, dto),
      'Đã cập nhật lịch và kiểm tra lại lô giữ hàng',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.CREATE)
  @Post('orders/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.OK)
  async cancelOrder(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.cancelOrder(id, query.warehouseId),
      'Đã hủy đơn xuất và hoàn lại hàng',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.RELEASE)
  @Post('orders/:id/release')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.OK)
  async release(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.releaseReservations(id, query.warehouseId),
      'Đã giải phóng giữ hàng',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.RELEASE)
  @Post('orders/:id/reservations/:reservationId/release')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.OK)
  async releaseOne(
    @Param('id', ParseIntPipe) id: number,
    @Param('reservationId', ParseIntPipe) reservationId: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.releaseReservations(
        id,
        query.warehouseId,
        reservationId,
      ),
      'Đã giải phóng giữ hàng',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('orders/:id/allocations')
  @ApiWorkflowResponse(WorkflowAllocationDto, HttpStatus.OK, 'array')
  async allocations(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    const order = await this.outboundService.getOrder(id, query.warehouseId);
    return responseSuccess(
      order.items.flatMap((line) => line.allocations),
      'Phân bổ của đơn',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('orders/:id/reservations')
  @ApiWorkflowResponse(WorkflowHoldDto, HttpStatus.OK, 'array')
  async reservations(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    const order = await this.outboundService.getOrder(id, query.warehouseId);
    return responseSuccess(
      order.items
        .flatMap((line) => line.allocations)
        .filter((a) => a.reservation)
        .map((a) => ({
          allocationId: a.id,
          sourceReservation: a.reservation,
          stagingReservationId: a.staging_reservation_id,
          stagingReservation: a.staging_reservation,
        })),
      'Giữ hàng của đơn',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('orders/:id/shortages')
  @ApiWorkflowResponse(WorkflowShortageLineDto, HttpStatus.OK, 'array')
  async shortages(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    const order = await this.outboundService.getOrder(id, query.warehouseId);
    return responseSuccess(
      order.items.map((line) => ({
        lineId: line.id,
        skuId: line.sku_id,
        shortageQuantity: line.shortageQuantity,
        actions: line.shortage_actions,
      })),
      'Thiếu hàng và phương án đã áp dụng',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('pick-tasks')
  @ApiWorkflowResponse(WorkflowPickTaskDto, HttpStatus.OK, 'list')
  async listPickTasks(@Query() query: OutboundListQueryDto) {
    return responseSuccess(
      await this.outboundService.listPickTasks(query),
      'Danh sách picking',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('pick-tasks/:id')
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.OK)
  async getPickTask(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.getPickTask(id, query.warehouseId),
      'Tiến độ picking',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.PICK)
  @Post('pick-tasks/:id/start')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowPickTaskDto, HttpStatus.OK)
  async startPick(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.startPick(id, query.warehouseId),
      'Đã bắt đầu picking',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.PICK)
  @Post('packages')
  @ApiWorkflowResponse(WorkflowPackageDto, HttpStatus.CREATED)
  async pack(@Body() dto: PackOutboundDto) {
    return responseSuccess(
      await this.outboundService.pack(dto),
      'Đã tạo kiện',
      HttpStatus.CREATED,
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.PICK)
  @Post('packages/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowOrderDto, HttpStatus.OK)
  async confirmPack(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.confirmPack(id, query.warehouseId),
      'Đã xác nhận đóng gói',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.PICK)
  @Post('packages/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowPackageDto, HttpStatus.OK)
  async cancelPack(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.outboundService.cancelPack(id, query.warehouseId),
      'Đã hủy kiện nháp',
    );
  }
  @RequirePermission(PERMISSION.OUTBOUND.READ)
  @Get('orders/:id/packages')
  @ApiWorkflowResponse(WorkflowPackageDto, HttpStatus.OK, 'array')
  async packages(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    const order = await this.outboundService.getOrder(id, query.warehouseId);
    return responseSuccess(order.packages, 'Kiện đóng gói của đơn');
  }
}
