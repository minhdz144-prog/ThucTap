import { HttpStatus, SWAGGER_CONFIG } from '../../../common/constant';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PERMISSION } from '../../../common/constant/permission.constant';
import {
  RequirePermission,
  RequirePermissions,
} from '../../../common/decorators/permission.decorator';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { RoleIdParamDto } from './dto/role-id-param.dto';
import {
  AssignRolePermissionsDto,
  CreateRoleDto,
  UpdateRoleDto,
} from './dto/role.dto';
import { RoleService } from './role.service';

@ApiTags('Roles & Permissions')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('roles')
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Get()
  @RequirePermission(PERMISSION.USER.READ)
  @ApiOperation({ summary: 'Get all roles and their assigned permissions' })
  async findAll() {
    return responseSuccess(
      await this.roleService.findAll(),
      'Get roles successfully',
    );
  }

  @Get('permissions')
  @RequirePermission(PERMISSION.USER.READ)
  @ApiOperation({ summary: 'Get all active permissions' })
  async findPermissions() {
    return responseSuccess(
      await this.roleService.findPermissions(),
      'Get permissions successfully',
    );
  }

  @Get(':id')
  @RequirePermission(PERMISSION.USER.READ)
  @ApiOperation({ summary: 'Get role details' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'Role ID',
  })
  async findOne(@Param() params: RoleIdParamDto) {
    return responseSuccess(
      await this.roleService.findOne(BigInt(params.id)),
      'Get role successfully',
    );
  }

  @Post()
  @RequirePermissions(PERMISSION.USER.CREATE, PERMISSION.USER.UPDATE)
  @ApiOperation({ summary: 'Create a role and assign its permissions' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Role created successfully',
  })
  async create(
    @Body() dto: CreateRoleDto,
    @Req() request: { user: { id: bigint } },
  ) {
    return responseSuccess(
      await this.roleService.create(dto, request.user.id),
      'Create role successfully',
      HttpStatus.CREATED,
    );
  }

  @Patch(':id')
  @RequirePermission(PERMISSION.USER.UPDATE)
  @ApiOperation({ summary: 'Update a role' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'Role ID',
  })
  async update(
    @Param() params: RoleIdParamDto,
    @Body() dto: UpdateRoleDto,
    @Req() request: { user: { id: bigint } },
  ) {
    return responseSuccess(
      await this.roleService.update(BigInt(params.id), dto, request.user.id),
      'Update role successfully',
    );
  }

  @Delete(':id')
  @RequirePermission(PERMISSION.USER.UPDATE)
  @ApiOperation({
    summary: 'Deactivate a role after its active user assignments are revoked',
  })
  @ApiParam({ name: 'id', required: true, type: String, example: '1' })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Role is assigned to active users',
  })
  async remove(
    @Param() params: RoleIdParamDto,
    @Req() request: { user: { id: bigint } },
  ) {
    return responseSuccess(
      await this.roleService.remove(BigInt(params.id), request.user.id),
      'Deactivate role successfully',
    );
  }

  @Put(':id/permissions')
  @RequirePermission(PERMISSION.USER.UPDATE)
  @ApiOperation({
    summary: 'Replace the complete permission set assigned to a role',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'Role ID',
  })
  async assignPermissions(
    @Param() params: RoleIdParamDto,
    @Body() dto: AssignRolePermissionsDto,
    @Req() request: { user: { id: bigint } },
  ) {
    return responseSuccess(
      await this.roleService.assignPermissions(
        BigInt(params.id),
        dto,
        request.user.id,
      ),
      'Assign role permissions successfully',
    );
  }
}
