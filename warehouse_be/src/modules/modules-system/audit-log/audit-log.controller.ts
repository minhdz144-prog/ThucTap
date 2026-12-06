import { SWAGGER_CONFIG } from '../../../common/constant';
import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PERMISSION } from '../../../common/constant/permission.constant';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { AuditLogService } from './audit-log.service';
import { QueryAuditLogDto } from './dto/query-audit-log.dto';

@ApiTags('Domain G - System Audit Log')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('audit-logs')
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  @RequirePermission(PERMISSION.AUDIT_LOG.READ)
  @ApiOperation({
    summary:
      'Truy xuất nhật ký Audit Log hệ thống (API Access & Sensitive Data Masking)',
    description:
      'Trả về danh sách lịch sử gọi API trong hệ thống, thời gian phản hồi, IP, thông tin user và các dữ liệu đã được làm sạch (lược bỏ password, token...).',
  })
  @ApiResponse({
    status: 200,
    description: 'Truy xuất nhật ký audit log thành công',
  })
  async getAuditLogs(@Query() query: QueryAuditLogDto) {
    const result = await this.auditLogService.getAuditLogs(query);
    return responseSuccess(
      result,
      'Truy xuất nhật ký audit log hệ thống thành công',
    );
  }
}
