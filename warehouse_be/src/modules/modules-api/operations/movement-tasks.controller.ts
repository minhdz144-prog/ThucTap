import {
  HttpStatus,
  MOVEMENT_KIND,
  PERMISSION,
  SWAGGER_CONFIG,
} from '../../../common/constant';

import {
  ApiWorkflowResponse,
  ApiWorkflowErrors,
  WorkflowMovementDto,
  WorkflowStockDto,
} from './dto/workflow-response.dto';
import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  ParseIntPipe,
  HttpCode,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { RequirePermission } from '../../../common/decorators/permission.decorator';

import { responseSuccess } from '../../../common/helpers/response.helper';
import { MovementTasksService } from './movement-tasks.service';
import { CreateMovementTaskDto } from './dto/movement-task.dto';
import {
  WarehouseQueryDto,
  OperationQueryDto,
  PendingStockQueryDto,
} from './dto/operation-query.dto';

@ApiWorkflowErrors()
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiTags('PUTAWAY documents')
@Controller('inbound/putaway')
export class MovementTasksController {
  constructor(private readonly service: MovementTasksService) {}
  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Get('tasks')
  @ApiOperation({ summary: 'Danh sách, phân trang và thống kê PUTAWAY' })
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK, 'list')
  async list(@Query() query: OperationQueryDto) {
    return responseSuccess(
      await this.service.list(MOVEMENT_KIND.PUTAWAY, query),
      'Danh sách lệnh',
    );
  }
  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Post('tasks')
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.CREATED)
  async create(@Body() dto: CreateMovementTaskDto) {
    return responseSuccess(
      await this.service.create(MOVEMENT_KIND.PUTAWAY, dto),
      'Đã lưu lệnh',
      HttpStatus.CREATED,
    );
  }
  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Get('tasks/:id')
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async get(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.service.get(MOVEMENT_KIND.PUTAWAY, id, query.warehouseId),
      'Chi tiết lệnh',
    );
  }
  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Patch('tasks/:id')
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async edit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateMovementTaskDto,
  ) {
    return responseSuccess(
      await this.service.edit(MOVEMENT_KIND.PUTAWAY, id, dto),
      'Đã sửa lệnh',
    );
  }
  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Post('tasks/:id/start')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async start(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.service.action(
        MOVEMENT_KIND.PUTAWAY,
        id,
        query.warehouseId,
        'start',
      ),
      'Đã start lệnh',
    );
  }
  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Post('tasks/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async cancel(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.service.action(
        MOVEMENT_KIND.PUTAWAY,
        id,
        query.warehouseId,
        'cancel',
      ),
      'Đã cancel lệnh',
    );
  }
  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Post('tasks/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async confirm(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.service.action(
        MOVEMENT_KIND.PUTAWAY,
        id,
        query.warehouseId,
        'confirm',
      ),
      'Đã confirm lệnh',
    );
  }
  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Get('pending-stock')
  @ApiWorkflowResponse(WorkflowStockDto, HttpStatus.OK, 'array')
  async pending(@Query() query: PendingStockQueryDto) {
    return responseSuccess(
      await this.service.pending(query.warehouseId, query.receiptId),
      'Hàng chờ cất',
    );
  }
}

@ApiWorkflowErrors()
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiTags('TRANSFER documents')
@Controller('transfer')
export class TransferRequestsController {
  constructor(private readonly service: MovementTasksService) {}
  @RequirePermission(PERMISSION.TRANSFER.CREATE)
  @Get('requests')
  @ApiOperation({ summary: 'Danh sách, phân trang và thống kê TRANSFER' })
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK, 'list')
  async list(@Query() query: OperationQueryDto) {
    return responseSuccess(
      await this.service.list(MOVEMENT_KIND.TRANSFER, query),
      'Danh sách lệnh',
    );
  }
  @RequirePermission(PERMISSION.TRANSFER.CREATE)
  @Post('requests')
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.CREATED)
  async create(@Body() dto: CreateMovementTaskDto) {
    return responseSuccess(
      await this.service.create(MOVEMENT_KIND.TRANSFER, dto),
      'Đã lưu lệnh',
      HttpStatus.CREATED,
    );
  }
  @RequirePermission(PERMISSION.TRANSFER.CREATE)
  @Get('requests/:id')
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async get(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.service.get(MOVEMENT_KIND.TRANSFER, id, query.warehouseId),
      'Chi tiết lệnh',
    );
  }
  @RequirePermission(PERMISSION.TRANSFER.CREATE)
  @Patch('requests/:id')
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async edit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateMovementTaskDto,
  ) {
    return responseSuccess(
      await this.service.edit(MOVEMENT_KIND.TRANSFER, id, dto),
      'Đã sửa lệnh',
    );
  }
  @RequirePermission(PERMISSION.TRANSFER.EXECUTE)
  @Post('requests/:id/start')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async start(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.service.action(
        MOVEMENT_KIND.TRANSFER,
        id,
        query.warehouseId,
        'start',
      ),
      'Đã start lệnh',
    );
  }
  @RequirePermission(PERMISSION.TRANSFER.CREATE)
  @Post('requests/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async cancel(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.service.action(
        MOVEMENT_KIND.TRANSFER,
        id,
        query.warehouseId,
        'cancel',
      ),
      'Đã cancel lệnh',
    );
  }
  @RequirePermission(PERMISSION.TRANSFER.EXECUTE)
  @Post('requests/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.OK)
  async confirm(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.service.action(
        MOVEMENT_KIND.TRANSFER,
        id,
        query.warehouseId,
        'confirm',
      ),
      'Đã confirm lệnh',
    );
  }
}
