import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HttpStatus, SWAGGER_CONFIG } from '../../../common/constant';
import { PERMISSION } from '../../../common/constant/permission.constant';
import {
  RequirePermission,
  RequirePermissions,
} from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { exactWire } from '../../../common/validation/numeric-contract';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { InventoryIdParamDto } from './dto/inventory-id-param.dto';
import { InventoryResponseDto } from './dto/inventory-response.dto';
import { QueryInventoryDto } from './dto/query-inventory.dto';
import { inventoryReadAccess, InventoryReader } from './inventory-query';
import { InventoryService } from './inventory.service';

@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiTags('Domain D - Inventory Model')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @RequirePermission(PERMISSION.INVENTORY.READ)
  @Get()
  @ApiOperation({ summary: 'Get list of inventory balances (Domain D)' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns list of inventory balances with pagination',
    type: [InventoryResponseDto],
  })
  async findAll(
    @Query() query: QueryInventoryDto,
    @Req() request?: InventoryReader,
  ) {
    const result = await this.inventoryService.findAll(
      query,
      request ? inventoryReadAccess(request) : undefined,
    );
    return responseSuccess(
      exactWire(result),
      'Get inventory list successfully',
    );
  }

  @RequirePermission(PERMISSION.INVENTORY.READ)
  @Get('summary')
  @ApiOperation({
    summary: 'Inventory counts for all matching records, before pagination',
  })
  async summary(
    @Query() query: QueryInventoryDto,
    @Req() request: InventoryReader,
  ) {
    const result = await this.inventoryService.summary(
      query,
      inventoryReadAccess(request),
    );
    return responseSuccess(
      exactWire(result),
      'Get inventory summary successfully',
    );
  }

  @RequirePermission(PERMISSION.INVENTORY.READ)
  @Get('export')
  async exportCsv(
    @Query() query: QueryInventoryDto,
    @Req() request: InventoryReader,
  ) {
    return responseSuccess(
      await this.inventoryService.exportCsv(
        query,
        inventoryReadAccess(request),
      ),
      'Xuất toàn bộ tồn kho đang lọc',
    );
  }

  @RequirePermissions(PERMISSION.INVENTORY.READ, PERMISSION.LOCATION.READ)
  @Get('location-summary')
  async locationSummary(@Query() query: QueryInventoryDto) {
    return responseSuccess(
      await this.inventoryService.locationSummary(query),
      'Tình trạng tồn tại các vị trí',
    );
  }

  @RequirePermission(PERMISSION.INVENTORY.READ)
  @Get(':id')
  @ApiOperation({ summary: 'Get inventory balance detail by ID' })
  @ApiParam({ name: 'id', example: 1 })
  @ApiResponse({ status: HttpStatus.OK, type: InventoryResponseDto })
  async findOne(
    @Param() params: InventoryIdParamDto,
    @Req() request?: InventoryReader,
  ) {
    const result = await this.inventoryService.findOne(
      params.id,
      request ? inventoryReadAccess(request) : undefined,
    );
    return responseSuccess(
      exactWire(result),
      'Get inventory detail successfully',
    );
  }

  @RequirePermission(PERMISSION.INVENTORY.RESERVE)
  @Post('reserve')
  @ApiOperation({ summary: 'Create stock reservation (Giữ chỗ tồn kho)' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Reservation created successfully and qtyReserved updated',
  })
  async createReservation(@Body() dto: CreateReservationDto) {
    const result = await this.inventoryService.createReservation(dto);
    return responseSuccess(
      exactWire(result),
      'Stock reservation created successfully',
    );
  }
}
