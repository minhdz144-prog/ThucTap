import {
  HttpStatus,
  MOVEMENT_KIND,
  OPENING_STOCK_IMPORT,
  PERMISSION,
  SWAGGER_CONFIG,
} from '../../../common/constant';

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { OperationQueryDto } from '../operations/dto/operation-query.dto';
import {
  ApiWorkflowResponse,
  WorkflowMovementDto,
  WorkflowSuggestionDto,
} from '../operations/dto/workflow-response.dto';
import { MovementTasksService } from '../operations/movement-tasks.service';
import { CancelReceiptDto } from './dto/cancel-receipt.dto';
import { ConfirmPutawayDto } from './dto/confirm-putaway.dto';
import { ConfirmReceiptDto } from './dto/confirm-receipt.dto';
import { CreateReceiptDto } from './dto/create-receipt.dto';
import { ImportOpeningStockDto } from './dto/opening-stock.dto';
import { SuggestPutawayDto } from './dto/suggest-putaway.dto';
import { ValidateLotDto } from './dto/validate-lot.dto';
import { InboundService } from './inbound.service';
import { OpeningStockPreviewService } from './opening-stock-preview.service';

interface AuthenticatedInboundRequest {
  user?: { id?: bigint };
}

const actorIdFromRequest = (request: AuthenticatedInboundRequest): bigint => {
  const actorId = request.user?.id;
  if (typeof actorId !== 'bigint' || actorId <= 0n) {
    throw new UnauthorizedException('Authenticated actor is required');
  }
  return actorId;
};

@ApiTags('Inbound & Opening Stock')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('inbound')
export class InboundController {
  constructor(
    private readonly inboundService: InboundService,
    private readonly openingStockPreviewService: OpeningStockPreviewService,
    private readonly movements: MovementTasksService,
  ) {}

  @RequirePermission(PERMISSION.STOCK.ADJUST)
  @Post('opening-stock/preview')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: OPENING_STOCK_IMPORT.MAX_FILE_BYTES },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    summary: 'Xem trước và kiểm tra từng dòng file Excel tồn đầu kỳ',
  })
  async previewOpeningStock(
    @UploadedFile() file: Express.Multer.File,
    @Query('warehouseId', ParseIntPipe) warehouseId: number,
  ) {
    return responseSuccess(
      await this.openingStockPreviewService.preview(file, warehouseId),
      'Xem trước tồn đầu kỳ thành công',
    );
  }

  @RequirePermission(PERMISSION.STOCK.ADJUST)
  @Get('opening-stock/warehouses')
  async openingStockWarehouses(
    @Req()
    req: {
      user: {
        user_roles: Array<{
          warehouse_id: bigint | null;
          role: { role_permissions: Array<{ permission: { code: string } }> };
        }>;
      };
    },
  ) {
    return responseSuccess(
      await this.inboundService.accessibleWarehouses(
        req.user.user_roles,
        PERMISSION.STOCK.ADJUST,
      ),
      'Lấy kho có quyền nhập tồn đầu kỳ thành công',
    );
  }

  @RequirePermission(PERMISSION.STOCK.ADJUST)
  @Post('opening-stock')
  @ApiOperation({
    summary:
      'BE-13: API Tồn đầu kỳ - Import Opening Stock chống chạy trùng (Idempotent - Nguyên tắc 7)',
  })
  async importOpeningStock(
    @Body() dto: ImportOpeningStockDto,
    @Req() req: AuthenticatedInboundRequest,
  ) {
    const data = await this.inboundService.importOpeningStock(
      dto,
      actorIdFromRequest(req),
    );
    return responseSuccess(
      data,
      'Import tồn đầu kỳ thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Post('receipts')
  @ApiOperation({
    summary:
      'BE-14: API Nhận hàng - Tạo bản nháp Phiếu tiếp nhận hàng (GRN - Sơ đồ BF_01)',
  })
  async createDraftReceipt(
    @Body() dto: CreateReceiptDto,
    @Req() req: { user: { id: bigint } },
  ) {
    const data = await this.inboundService.createDraftReceipt(dto, req.user.id);
    return responseSuccess(
      data,
      'Tạo bản nháp phiếu nhận hàng thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Get('receipts/list')
  async listReceiptPage(@Query() query: OperationQueryDto) {
    return responseSuccess(
      await this.inboundService.listReceiptPage(query),
      'Lấy danh sách phiếu nhận hàng thành công',
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Get('receipts')
  async listReceipts(@Query('warehouseId', ParseIntPipe) warehouseId: number) {
    return responseSuccess(
      await this.inboundService.listReceipts(BigInt(warehouseId)),
      'Lấy danh sách phiếu nhận hàng thành công',
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Get('receipt-options')
  async receiptOptions(@Query('supplierId', ParseIntPipe) supplierId: number) {
    return responseSuccess(
      await this.inboundService.receiptOptions(BigInt(supplierId)),
      'Lấy SKU và UoM của nhà cung cấp thành công',
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Get('supplier-options')
  async supplierOptions() {
    return responseSuccess(
      await this.inboundService.supplierOptions(),
      'Lấy nhà cung cấp đang hoạt động thành công',
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Get('warehouse-options')
  async receiptWarehouseOptions(
    @Req()
    req: {
      user: {
        user_roles: Array<{
          warehouse_id: bigint | null;
          role: { role_permissions: Array<{ permission: { code: string } }> };
        }>;
      };
    },
  ) {
    return responseSuccess(
      await this.inboundService.accessibleWarehouses(
        req.user.user_roles,
        PERMISSION.INBOUND.CREATE,
      ),
      'Lấy kho có quyền tạo phiếu thành công',
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Get('receipts/:id')
  async getReceipt(
    @Param('id', ParseIntPipe) id: number,
    @Query('warehouseId', ParseIntPipe) warehouseId: number,
  ) {
    return responseSuccess(
      await this.inboundService.getReceipt(BigInt(id), BigInt(warehouseId)),
      'Lấy phiếu nhận hàng thành công',
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Post('lots/validate')
  @ApiOperation({
    summary:
      'BE-15: API Nhận hàng - Kiểm tra & Xác thực mã Lô và Hạn sử dụng (BR-D-04, BR-D-05)',
  })
  async validateLot(@Body() dto: ValidateLotDto) {
    const data = await this.inboundService.validateLot(dto);
    return responseSuccess(data, 'Mã Lô và Hạn sử dụng hợp lệ');
  }

  @RequirePermission(PERMISSION.INBOUND.RECEIVE)
  @Post('receipts/confirm')
  @ApiOperation({
    summary:
      'BE-16: API Nhận hàng - Xác nhận nhập kho & Ghi thẻ kho nguyên tử (RECEIPT -> RECV Location)',
  })
  async confirmReceipt(
    @Body() dto: ConfirmReceiptDto,
    @Req() req: AuthenticatedInboundRequest,
  ) {
    const data = await this.inboundService.confirmReceipt(
      dto,
      actorIdFromRequest(req),
    );
    return responseSuccess(
      data,
      'Xác nhận nhập kho và ghi thẻ kho thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.INBOUND.CREATE)
  @Post('receipts/cancel')
  @ApiOperation({
    summary: 'Hủy phiếu nhập nháp, giữ lịch sử và không thay đổi tồn kho',
  })
  async cancelReceipt(
    @Body() dto: CancelReceiptDto,
    @Req() req: AuthenticatedInboundRequest,
  ) {
    return responseSuccess(
      await this.inboundService.cancelReceipt(dto, actorIdFromRequest(req)),
      'Đã hủy phiếu nhập',
    );
  }

  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Post('putaway/suggest')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Gợi ý BIN STORAGE đủ sức chứa (không tạo lệnh)',
  })
  @ApiWorkflowResponse(WorkflowSuggestionDto)
  async suggestPutawayLocations(@Body() dto: SuggestPutawayDto) {
    const data = await this.movements.suggest(
      dto.warehouseId,
      dto.skuId,
      dto.quantity,
      dto.uomId,
    );
    return responseSuccess(data, 'Gợi ý vị trí cất hàng thành công');
  }

  @RequirePermission(PERMISSION.PUTAWAY.CONFIRM)
  @Post('putaway/confirm')
  @ApiOperation({
    summary:
      'BE-18: API Cất hàng - Xác nhận cất vào kệ (Cặp giao dịch đối ứng: PUTAWAY_OUT & PUTAWAY_IN)',
  })
  @ApiWorkflowResponse(WorkflowMovementDto, HttpStatus.CREATED)
  async confirmPutaway(@Body() dto: ConfirmPutawayDto) {
    const data = await this.movements.legacy(MOVEMENT_KIND.PUTAWAY, dto, true);
    return responseSuccess(
      data,
      'Xác nhận cất hàng vào kệ thành công (Ghi cặp giao dịch đối ứng)',
      HttpStatus.CREATED,
    );
  }
}
