import {
  HttpStatus,
  PERMISSION,
  SWAGGER_CONFIG,
  VALIDATION_PATTERN,
} from '../../../../common/constant';

import {
  BadRequestException,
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
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { SuppliersService } from './suppliers.service';
import {
  CreateSupplierDto,
  UpdateSupplierDto,
  CreateSkuSupplierDto,
  UpdateSkuSupplierDto,
} from '../dto/supplier.dto';
import { responseSuccess } from '../../../../common/helpers/response.helper';
import { RequirePermission } from '../../../../common/decorators/permission.decorator';

@ApiTags('Master Data - Suppliers')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('master-data')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  // =============================================================
  // SUPPLIER CRUD (NHÀ CUNG CẤP NÔNG SẢN)
  // =============================================================

  @RequirePermission(PERMISSION.SUPPLIER.READ)
  @Get('suppliers')
  @ApiOperation({
    summary: 'Lấy danh sách nhà cung cấp nông sản (SUPPLIER.READ)',
  })
  @ApiQuery({ name: 'keyword', required: false, example: 'Đà Lạt' })
  async findAllSuppliers(@Query('keyword') keyword?: string) {
    const data = await this.suppliersService.findAllSuppliers(keyword);
    return responseSuccess(data, 'Lấy danh sách nhà cung cấp thành công');
  }

  @RequirePermission(PERMISSION.SUPPLIER.READ)
  @Get('suppliers/:id')
  @ApiOperation({ summary: 'Xem chi tiết nhà cung cấp' })
  @ApiParam({ name: 'id', example: 1 })
  async findOneSupplier(@Param('id', ParseIntPipe) id: number) {
    const data = await this.suppliersService.findOneSupplier(id);
    return responseSuccess(data, 'Lấy chi tiết nhà cung cấp thành công');
  }

  @RequirePermission(PERMISSION.SUPPLIER.CREATE)
  @Post('suppliers')
  @ApiOperation({ summary: 'Tạo nhà cung cấp nông sản mới (SUPPLIER.CREATE)' })
  async createSupplier(@Body() dto: CreateSupplierDto) {
    const data = await this.suppliersService.createSupplier(dto);
    return responseSuccess(
      data,
      'Tạo nhà cung cấp thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.SUPPLIER.UPDATE)
  @Put('suppliers/:id')
  @ApiOperation({
    summary:
      'BE-12b: API Master Data - Cập nhật thông tin nhà cung cấp nông sản',
  })
  @ApiParam({ name: 'id', example: 1 })
  async updateSupplier(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSupplierDto,
  ) {
    const data = await this.suppliersService.updateSupplier(id, dto);
    return responseSuccess(data, 'Cập nhật nhà cung cấp thành công');
  }

  @RequirePermission(PERMISSION.SUPPLIER.UPDATE)
  @Delete('suppliers/:id')
  @ApiOperation({
    summary:
      'BE-12b: API Master Data - Vô hiệu hóa / Xóa nhà cung cấp nông sản',
  })
  @ApiParam({ name: 'id', example: 1 })
  async deleteSupplier(@Param('id', ParseIntPipe) id: number) {
    const data = await this.suppliersService.deleteSupplier(id);
    return responseSuccess(data, 'Vô hiệu hóa nhà cung cấp thành công');
  }

  // =============================================================
  // SKU - SUPPLIER MAPPING & BẢNG GIÁ NHẬP (BE-12b BẢNG GIÁ NHẬP)
  // =============================================================

  @RequirePermission(PERMISSION.SUPPLIER.READ)
  @Get('sku-suppliers')
  @ApiOperation({
    summary:
      'BE-12b: API Master Data - Lấy danh sách Bảng giá nhập & liên kết SKU - Nhà cung cấp',
  })
  @ApiQuery({ name: 'skuId', required: false, example: 1 })
  @ApiQuery({ name: 'supplierId', required: false, example: 1 })
  @ApiQuery({ name: 'includeInactive', required: false, type: Boolean })
  async findAllSkuSuppliers(
    @Query('skuId') skuId?: string,
    @Query('supplierId') supplierId?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    const parseId = (value?: string) => {
      if (value === undefined) return undefined;
      if (
        !VALIDATION_PATTERN.POSITIVE_INTEGER.test(value) ||
        !Number.isSafeInteger(Number(value))
      )
        throw new BadRequestException('Invalid SKU or supplier ID');
      return Number(value);
    };
    if (
      includeInactive !== undefined &&
      !['true', 'false'].includes(includeInactive)
    )
      throw new BadRequestException('includeInactive must be true or false');
    const data = await this.suppliersService.findAllSkuSuppliers(
      parseId(skuId),
      parseId(supplierId),
      includeInactive === 'true',
    );
    return responseSuccess(data, 'Lấy danh sách bảng giá nhập NCC thành công');
  }

  @RequirePermission(PERMISSION.SUPPLIER.READ)
  @Get('sku-suppliers/:id')
  @ApiOperation({
    summary:
      'BE-12b: API Master Data - Xem chi tiết 1 bản ghi Bảng giá nhập / Liên kết SKU-NCC',
  })
  @ApiParam({ name: 'id', example: 1 })
  async findOneSkuSupplier(@Param('id', ParseIntPipe) id: number) {
    const data = await this.suppliersService.findOneSkuSupplier(id);
    return responseSuccess(data, 'Lấy chi tiết bảng giá nhập NCC thành công');
  }

  @RequirePermission(PERMISSION.SUPPLIER.CREATE)
  @Post('sku-suppliers')
  @ApiOperation({
    summary:
      'BE-12b: API Master Data - Tạo liên kết SKU với Nhà cung cấp & Thiết lập Giá nhập',
  })
  async createSkuSupplier(@Body() dto: CreateSkuSupplierDto) {
    const data = await this.suppliersService.createSkuSupplier(dto);
    return responseSuccess(
      data,
      'Gán nhà cung cấp và giá nhập cho SKU thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.SUPPLIER.UPDATE)
  @Put('sku-suppliers/:id')
  @ApiOperation({
    summary:
      'BE-12b: API Master Data - Cập nhật liên kết SKU-NCC & Giá nhập trong Bảng giá',
  })
  @ApiParam({ name: 'id', example: 1 })
  async updateSkuSupplier(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSkuSupplierDto,
  ) {
    const data = await this.suppliersService.updateSkuSupplier(id, dto);
    return responseSuccess(data, 'Cập nhật bảng giá nhập NCC thành công');
  }

  @RequirePermission(PERMISSION.SUPPLIER.UPDATE)
  @Delete('sku-suppliers/:id')
  @ApiOperation({
    summary:
      'BE-12b: API Master Data - Vô hiệu hóa liên kết SKU-NCC trong Bảng giá',
  })
  @ApiParam({ name: 'id', example: 1 })
  async deleteSkuSupplier(@Param('id', ParseIntPipe) id: number) {
    const data = await this.suppliersService.deleteSkuSupplier(id);
    return responseSuccess(data, 'Vô hiệu hóa liên kết SKU-NCC thành công');
  }
}
