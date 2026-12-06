import { HttpStatus, SWAGGER_CONFIG } from '../../../common/constant';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSION } from '../../../common/constant/permission.constant';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { WarehouseQueryDto } from '../operations/dto/operation-query.dto';
import { OutboundReturnsService } from './outbound-returns.service';
import {
  ReturnDestroyDto,
  ReturnQcDto,
  ReturnReverseDto,
} from './dto/return-actions.dto';

@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiTags('Outbound & Returns (Xuất kho & Trả hàng)')
@Controller('outbound')
export class OutboundReturnsController {
  constructor(private readonly returns: OutboundReturnsService) {}

  @Get('orders/:id/returnable-items')
  @RequirePermission(PERMISSION.OUTBOUND.RETURN)
  @ApiOperation({
    summary: 'Lượng còn được trả theo dòng đơn xuất và lô đã giao',
  })
  async returnable(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.returns.returnableItems(id, query.warehouseId),
      'Lấy lượng hàng còn được trả',
    );
  }

  @Get('returns/:returnNo')
  @RequirePermission(PERMISSION.OUTBOUND.RETURN)
  @ApiOperation({
    summary: 'Đọc phiếu trả hàng và biên bản kiểm tra từ thẻ kho',
  })
  async detail(
    @Param('returnNo') returnNo: string,
    @Query() query: WarehouseQueryDto,
  ) {
    return responseSuccess(
      await this.returns.detail(returnNo, query.warehouseId),
      'Lấy phiếu trả hàng',
    );
  }

  @Post('returns/:returnNo/qc')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSION.OUTBOUND.RETURN)
  @ApiOperation({
    summary:
      'QC hàng trả: chuyển lượng còn chờ kiểm tra sang STORAGE hoặc DAMAGED',
  })
  async qc(@Param('returnNo') returnNo: string, @Body() dto: ReturnQcDto) {
    return responseSuccess(
      await this.returns.qc(returnNo, dto),
      'Hoàn tất phân loại QC',
    );
  }

  @Post('returns/:returnNo/reverse')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSION.OUTBOUND.RETURN)
  @ApiOperation({ summary: 'Đảo toàn bộ phiếu trả chưa xử lý QC' })
  async reverse(
    @Param('returnNo') returnNo: string,
    @Body() dto: ReturnReverseDto,
  ) {
    return responseSuccess(
      await this.returns.reverse(returnNo, dto),
      'Đảo phiếu trả hàng',
    );
  }
  @Post('returns/:returnNo/destroy')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSION.OUTBOUND.RETURN)
  @ApiOperation({
    summary: 'Ghi giảm tồn khi hủy vật lý lượng hàng trả đã phân loại DAMAGED',
  })
  async destroy(
    @Param('returnNo') returnNo: string,
    @Body() dto: ReturnDestroyDto,
  ) {
    return responseSuccess(
      await this.returns.destroy(returnNo, dto),
      'Ghi nhận hủy hàng trả',
    );
  }
}
