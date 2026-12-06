import { HttpStatus, SWAGGER_CONFIG } from '../../../../common/constant';
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { WarehousesService } from './warehouses.service';
import {
  CreateWarehouseDto,
  CreateLocationDto,
  UpdateWarehouseDto,
  UpdateLocationDto,
} from '../dto/warehouse-location.dto';
import { responseSuccess } from '../../../../common/helpers/response.helper';
import { RequirePermission } from '../../../../common/decorators/permission.decorator';
import { PERMISSION } from '../../../../common/constant/permission.constant';

@ApiTags('Master Data - Warehouses & Locations')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('master-data')
export class WarehousesController {
  constructor(private readonly warehousesService: WarehousesService) {}

  @RequirePermission(PERMISSION.WAREHOUSE.READ)
  @Get('warehouses')
  @ApiOperation({ summary: 'Lấy danh sách nhà kho (WAREHOUSE.READ)' })
  async findAllWarehouses() {
    const data = await this.warehousesService.findAllWarehouses();
    return responseSuccess(data, 'Lấy danh sách nhà kho thành công');
  }

  @RequirePermission(PERMISSION.WAREHOUSE.READ)
  @Get('warehouses/:id')
  @ApiOperation({ summary: 'Xem chi tiết nhà kho' })
  @ApiParam({ name: 'id', example: 1 })
  async findOneWarehouse(@Param('id', ParseIntPipe) id: number) {
    const data = await this.warehousesService.findOneWarehouse(id);
    return responseSuccess(data, 'Lấy chi tiết nhà kho thành công');
  }

  @RequirePermission(PERMISSION.WAREHOUSE.CREATE)
  @Post('warehouses')
  @ApiOperation({ summary: 'Tạo nhà kho mới (WAREHOUSE.CREATE)' })
  async createWarehouse(@Body() dto: CreateWarehouseDto) {
    const data = await this.warehousesService.createWarehouse(dto);
    return responseSuccess(data, 'Tạo nhà kho thành công', HttpStatus.CREATED);
  }

  @RequirePermission(PERMISSION.WAREHOUSE.UPDATE)
  @Put('warehouses/:id')
  @ApiOperation({ summary: 'Cập nhật kho (WAREHOUSE.UPDATE)' })
  async updateWarehouse(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWarehouseDto,
  ) {
    const data = await this.warehousesService.updateWarehouse(id, dto);
    return responseSuccess(data, 'Cập nhật kho thành công');
  }

  @RequirePermission(PERMISSION.WAREHOUSE.DELETE)
  @Delete('warehouses/:id')
  @ApiOperation({ summary: 'Vô hiệu hoá kho (WAREHOUSE.DELETE)' })
  async deactivateWarehouse(@Param('id', ParseIntPipe) id: number) {
    const data = await this.warehousesService.deactivateWarehouse(id);
    return responseSuccess(data, 'Vô hiệu hoá kho thành công');
  }

  @RequirePermission(PERMISSION.LOCATION.READ)
  @Get('locations')
  @ApiOperation({ summary: 'Lấy danh sách ô kệ vị trí (LOCATION.READ)' })
  @ApiQuery({ name: 'warehouseId', required: false, example: 1 })
  async findAllLocations(@Query('warehouseId') warehouseId?: string) {
    const data = await this.warehousesService.findAllLocations(
      warehouseId ? +warehouseId : undefined,
    );
    return responseSuccess(data, 'Lấy danh sách vị trí thành công');
  }

  @RequirePermission(PERMISSION.LOCATION.READ)
  @Get('locations/:id')
  @ApiOperation({ summary: 'Xem chi tiết vị trí (LOCATION.READ)' })
  async findOneLocation(@Param('id', ParseIntPipe) id: number) {
    const data = await this.warehousesService.findOneLocation(id);
    return responseSuccess(data, 'Lấy chi tiết vị trí thành công');
  }

  @RequirePermission(PERMISSION.LOCATION.READ)
  @Get('warehouses/:id/location-tree')
  @ApiOperation({ summary: 'Lấy cây phân cấp vị trí ô kệ (BIN/ZONE) theo kho' })
  @ApiParam({ name: 'id', example: 1 })
  async findLocationTree(@Param('id', ParseIntPipe) id: number) {
    const data = await this.warehousesService.findLocationTree(id);
    return responseSuccess(data, 'Lấy cây vị trí ô kệ thành công');
  }

  @RequirePermission(PERMISSION.LOCATION.CREATE)
  @Post('locations')
  @ApiOperation({ summary: 'Tạo ô kệ vị trí kho mới (LOCATION.CREATE)' })
  async createLocation(@Body() dto: CreateLocationDto) {
    const data = await this.warehousesService.createLocation(dto);
    return responseSuccess(
      data,
      'Tạo ô kệ vị trí thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.LOCATION.UPDATE)
  @Put('locations/:id')
  @ApiOperation({ summary: 'Cập nhật vị trí (LOCATION.UPDATE)' })
  async updateLocation(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLocationDto,
  ) {
    const data = await this.warehousesService.updateLocation(id, dto);
    return responseSuccess(data, 'Cập nhật vị trí thành công');
  }

  @RequirePermission(PERMISSION.LOCATION.DELETE)
  @Delete('locations/:id')
  @ApiOperation({ summary: 'Vô hiệu hoá vị trí (LOCATION.DELETE)' })
  async deactivateLocation(@Param('id', ParseIntPipe) id: number) {
    const data = await this.warehousesService.deactivateLocation(id);
    return responseSuccess(data, 'Vô hiệu hoá vị trí thành công');
  }
}
