import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { SWAGGER_CONFIG } from '../../../../common/constant';
import { PERMISSION } from '../../../../common/constant/permission.constant';
import { RequirePermission } from '../../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../../common/helpers/response.helper';
import {
  inventoryReadAccess,
  InventoryReader,
} from '../../inventory/inventory-query';
import { ConvertUomDto, ConvertUomExactDto } from '../dto/uom-conversion.dto';
import { BarcodeLookupService } from '../services/barcode-lookup.service';
import { UomConversionService } from '../services/uom-conversion.service';

@ApiTags('Master Data - Scanners & Lookup')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('master-data')
export class LookupController {
  constructor(
    private readonly barcodeLookupService: BarcodeLookupService,
    private readonly uomConversionService: UomConversionService,
  ) {}

  @RequirePermission(PERMISSION.SKU.READ)
  @Get('lookup/barcode/:code')
  @ApiOperation({
    summary:
      'BR-C-09: Tra cứu nhanh mã vạch Barcode SKU hoặc Mã vị trí BIN cho máy quét (Mobile Scanner)',
  })
  @ApiParam({
    name: 'code',
    example: '8935001234567',
    description: 'Mã vạch Barcode, Mã SKU, hoặc Mã vị trí ô kệ BIN',
  })
  async lookupBarcode(
    @Param('code') code: string,
    @Req() request: InventoryReader,
  ) {
    const data = await this.barcodeLookupService.lookupCode(
      code,
      inventoryReadAccess(request).location,
    );
    return responseSuccess(data, 'Tra cứu thông tin thành công');
  }

  @RequirePermission(PERMISSION.UOM.READ)
  @Post('uoms/convert-exact')
  @ApiOperation({
    summary: 'Quy đổi với string ID và decimal string; HALF_UP scale 4',
  })
  async convertExact(@Body() dto: ConvertUomExactDto) {
    return responseSuccess(
      await this.uomConversionService.convertExact(dto),
      'Quy đổi đơn vị tính thành công',
    );
  }

  @RequirePermission(PERMISSION.UOM.READ)
  @Post('uoms/convert')
  @ApiOperation({
    summary:
      'Quy đổi số lượng đơn vị tính (UoM Conversion) về đơn vị chuẩn hoặc đơn vị khác',
  })
  async convertUom(@Body() dto: ConvertUomDto) {
    const data = await this.uomConversionService.convertUom(dto);
    return responseSuccess(data, 'Quy đổi đơn vị tính thành công');
  }
}
