import { HttpStatus, SWAGGER_CONFIG } from '../../../common/constant';
import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { InventoryVisualQueryDto } from './dto/inventory-visual-query.dto';
import { StockLedgerHistoryQueryDto } from './dto/stock-ledger-history-query.dto';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { PERMISSION } from '../../../common/constant/permission.constant';

@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@ApiTags('Domain E - Reporting & Audit Trail')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @RequirePermission(PERMISSION.REPORT.READ)
  @Get('stock-ledger')
  @ApiOperation({
    summary: 'Thẻ kho; transactionType=RETURN trả phiếu trả hàng theo chứng từ',
  })
  async getStockLedger(@Query() query: StockLedgerHistoryQueryDto) {
    return responseSuccess(
      await this.reportsService.getStockLedger(query),
      'Lấy dữ liệu thẻ kho',
    );
  }

  @RequirePermission(PERMISSION.REPORT.READ)
  @Get('inventory-visual')
  @ApiOperation({
    summary:
      'API Báo cáo: Tồn kho trực quan theo Kệ/Lô & Cảnh báo hạn dùng (BE-33)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'Trả về báo cáo tồn kho trực quan phân loại theo ô kệ, lô hàng và cảnh báo hạn dùng (3 ngày, 7 ngày, đã hết hạn)',
  })
  async getInventoryVisual(@Query() query: InventoryVisualQueryDto) {
    const result = await this.reportsService.getInventoryVisual(query);
    return responseSuccess(
      result,
      'Lấy báo cáo tồn kho trực quan và cảnh báo hạn dùng thành công',
    );
  }

  @RequirePermission(PERMISSION.REPORT.READ)
  @Get('stock-ledger-history/export')
  async exportLedger(@Query() query: StockLedgerHistoryQueryDto) {
    return responseSuccess(
      await this.reportsService.exportLedgerCsv(query),
      'Xuất toàn bộ thẻ kho đang lọc',
    );
  }

  @RequirePermission(PERMISSION.REPORT.READ)
  @Get('stock-ledger-history')
  @ApiOperation({
    summary:
      'API Báo cáo: Truy xuất Lịch sử thẻ kho & Sổ chi tiết hàng hóa (BE-34)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'Trả về sổ chi tiết hàng hóa và lịch sử biến động thẻ kho theo SKU, Lô, Vị trí và Khoảng thời gian',
  })
  async getStockLedgerHistory(@Query() query: StockLedgerHistoryQueryDto) {
    const result = await this.reportsService.getStockLedgerHistory(query);
    return responseSuccess(
      result,
      'Truy xuất lịch sử thẻ kho và sổ chi tiết hàng hóa thành công',
    );
  }
}
