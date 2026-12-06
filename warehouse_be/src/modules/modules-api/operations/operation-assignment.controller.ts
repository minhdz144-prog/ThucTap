import { PERMISSION } from '../../../common/constant';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, Min } from 'class-validator';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { WarehouseQueryDto } from './dto/operation-query.dto';
import {
  OperationAssignmentService,
  OperationDocumentType,
  documentPermissions,
} from './operation-assignment.service';
class AssignmentQuery extends WarehouseQueryDto {
  @IsIn(Object.keys(documentPermissions)) documentType: OperationDocumentType;
}
class AssignmentBody extends AssignmentQuery {
  @IsInt() @Min(1) assignedTo: number;
}
class ReviewBody extends AssignmentQuery {
  @IsBoolean() approve: boolean;
}
@ApiTags('Operational assignments')
@ApiBearerAuth()
@Controller('operations/assignments')
export class OperationAssignmentController {
  constructor(private readonly service: OperationAssignmentService) {}
  @Get(':id')
  @RequirePermission(PERMISSION.OPERATION.READ)
  async detail(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: AssignmentQuery,
  ) {
    return responseSuccess(
      await this.service.detail(query.documentType, id, query.warehouseId),
      'Phân công và nhân viên hợp lệ',
    );
  }
  @Post(':id')
  @RequirePermission(PERMISSION.OPERATION.ASSIGN)
  async assign(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AssignmentBody,
  ) {
    return responseSuccess(
      await this.service.assign(
        body.documentType,
        id,
        body.warehouseId,
        body.assignedTo,
      ),
      'Đã phân công; cần quản lý duyệt',
    );
  }
  @Post(':id/review')
  @RequirePermission(PERMISSION.OPERATION.APPROVE)
  async review(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ReviewBody,
  ) {
    return responseSuccess(
      await this.service.review(
        body.documentType,
        id,
        body.warehouseId,
        body.approve,
      ),
      'Đã xét duyệt phân công',
    );
  }
}
