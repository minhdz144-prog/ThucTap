import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { HttpStatus, SWAGGER_CONFIG } from '../../../../common/constant';
import { PERMISSION } from '../../../../common/constant/permission.constant';
import {
  RequirePermission,
  RequirePermissions,
} from '../../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../../common/helpers/response.helper';
import {
  CreateBarcodeDto,
  CreateSkuDto,
  UpdateSkuDto,
} from '../dto/sku-barcode.dto';
import { SkuLabelService } from '../services/sku-label.service';
import { SkusService } from './skus.service';

@ApiTags('Master Data - SKUs & Barcodes')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('master-data')
export class SkusController {
  constructor(
    private readonly skusService: SkusService,
    private readonly skuLabelService: SkuLabelService,
  ) {}

  @RequirePermissions(PERMISSION.SKU.READ, PERMISSION.UOM.READ)
  @Get('skus/:skuId/uoms/:uomId/label')
  @ApiOperation({ summary: 'Tem QR SKU/UOM từ mã vạch đang hoạt động' })
  async label(@Param('skuId') skuId: string, @Param('uomId') uomId: string) {
    return responseSuccess(
      await this.skuLabelService.get(skuId, uomId),
      'Lấy tem SKU thành công',
    );
  }

  @RequirePermission(PERMISSION.SKU.READ)
  @Get('skus')
  @ApiOperation({ summary: 'Lấy danh sách nông sản SKU (SKU.READ)' })
  @ApiQuery({ name: 'categoryId', required: false, example: 1 })
  @ApiQuery({ name: 'keyword', required: false, example: 'Cà chua' })
  async findAllSkus(
    @Query('categoryId') categoryId?: string,
    @Query('keyword') keyword?: string,
  ) {
    const data = await this.skusService.findAllSkus({
      categoryId: categoryId ? +categoryId : undefined,
      keyword,
    });
    return responseSuccess(data, 'Lấy danh sách SKU thành công');
  }

  @RequirePermission(PERMISSION.SKU.READ)
  @Get('skus/:id')
  @ApiOperation({ summary: 'Xem chi tiết nông sản SKU' })
  @ApiParam({ name: 'id', example: 1 })
  async findOneSku(@Param('id', ParseIntPipe) id: number) {
    const data = await this.skusService.findOneSku(id);
    return responseSuccess(data, 'Lấy chi tiết SKU thành công');
  }

  @RequirePermission(PERMISSION.SKU.CREATE)
  @Post('skus')
  @ApiOperation({ summary: 'Tạo mã nông sản SKU mới (SKU.CREATE)' })
  async createSku(@Body() dto: CreateSkuDto) {
    const data = await this.skusService.createSku(dto);
    return responseSuccess(data, 'Tạo SKU thành công', HttpStatus.CREATED);
  }

  @RequirePermission(PERMISSION.SKU.UPDATE)
  @Put('skus/:id')
  @ApiOperation({ summary: 'Cập nhật thông tin nông sản SKU (SKU.UPDATE)' })
  @ApiParam({ name: 'id', example: 1 })
  async updateSku(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSkuDto,
  ) {
    const data = await this.skusService.updateSku(id, dto);
    return responseSuccess(data, 'Cập nhật SKU thành công');
  }

  @RequirePermission(PERMISSION.BARCODE.CREATE)
  @Get('barcode-targets')
  @ApiOperation({
    summary: 'Lấy SKU và đơn vị tính có thể gắn mã vạch (BARCODE.CREATE)',
  })
  async findBarcodeTargets() {
    const data = await this.skusService.findBarcodeTargets();
    return responseSuccess(data, 'Lấy danh sách SKU và đơn vị tính thành công');
  }

  @RequirePermission(PERMISSION.BARCODE.CREATE)
  @Post('barcodes')
  @ApiOperation({ summary: 'Thêm mã vạch Barcode cho SKU (BARCODE.CREATE)' })
  async createBarcode(@Body() dto: CreateBarcodeDto) {
    const data = await this.skusService.createBarcode(dto);
    return responseSuccess(data, 'Tạo Barcode thành công', HttpStatus.CREATED);
  }
}
