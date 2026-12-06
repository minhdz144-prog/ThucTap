import { HttpStatus, SWAGGER_CONFIG } from '../../../common/constant';
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Req,
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { RequirePermission } from '../../../common/decorators/permission.decorator';
import { QueryUserDto } from './dto/query-location.dto';
import { AssignRoleDto } from './dto/assign-role.dto';
import {
  UserIdParamDto,
  UserRoleAssignmentParamDto,
} from './dto/user-id-param.dto';
import { PERMISSION } from '../../../common/constant/permission.constant';

@ApiTags('Users')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('roles')
  @RequirePermission(PERMISSION.USER.READ)
  async roles() {
    return responseSuccess(
      await this.userService.roles(),
      'Get roles successfully',
    );
  }

  @Post(':id/roles')
  @RequirePermission(PERMISSION.USER.UPDATE)
  @ApiOperation({ summary: 'Assign a role to a user' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'User ID',
  })
  async assignRole(
    @Param() params: UserIdParamDto,
    @Body() dto: AssignRoleDto,
    @Req() request: { user: { id: bigint } },
  ) {
    return responseSuccess(
      await this.userService.assignRole(
        BigInt(params.id),
        dto,
        request.user.id,
      ),
      'Role assigned',
    );
  }

  @Post(':id/lock')
  @RequirePermission(PERMISSION.USER.UPDATE)
  @ApiOperation({
    summary: 'Lock a user account until an administrator unlocks it',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'User ID',
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found' })
  async lock(
    @Param() params: UserIdParamDto,
    @Req() request: { user: { id: bigint } },
  ) {
    return responseSuccess(
      await this.userService.lock(BigInt(params.id), request.user.id),
      'User account locked',
    );
  }

  @Post(':id/unlock')
  @RequirePermission(PERMISSION.USER.UPDATE)
  @ApiOperation({ summary: 'Unlock a user account' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'User ID',
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found' })
  async unlock(
    @Param() params: UserIdParamDto,
    @Req() request: { user: { id: bigint } },
  ) {
    return responseSuccess(
      await this.userService.unlock(BigInt(params.id), request.user.id),
      'User account unlocked',
    );
  }

  @Delete(':id/roles/:assignmentId')
  @RequirePermission(PERMISSION.USER.UPDATE)
  @ApiOperation({ summary: 'Revoke a role assignment from a user' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'User ID',
  })
  @ApiParam({
    name: 'assignmentId',
    required: true,
    type: String,
    example: '1',
    description: 'User-role assignment ID',
  })
  async revokeRole(
    @Param() params: UserRoleAssignmentParamDto,
    @Req() request: { user: { id: bigint } },
  ) {
    return responseSuccess(
      await this.userService.revokeRole(
        BigInt(params.id),
        BigInt(params.assignmentId),
        request.user.id,
      ),
      'Role revoked',
    );
  }

  // Create User
  @Post()
  @RequirePermission(PERMISSION.USER.CREATE)
  @ApiOperation({ summary: 'Create a new user' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'User created successfully',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input or email already exists',
  })
  async create(
    @Body() createUserDto: CreateUserDto,
    @Req() request: { user: { id: bigint } },
  ) {
    const result = await this.userService.create(
      createUserDto,
      request.user.id,
    );
    return responseSuccess(result, 'Create user successfully');
  }

  // Get All Users
  @Get()
  @RequirePermission(PERMISSION.USER.READ)
  @ApiOperation({ summary: 'Get list of users (with pagination and search)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, type: Number, example: 10 })
  @ApiQuery({
    name: 'keyword',
    required: false,
    type: String,
    description: 'Search by name, email, or phone',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of users returned successfully',
  })
  async findAll(@Query() query: QueryUserDto) {
    const result = await this.userService.findAll(query);
    return result;
  }

  // Get Detail User
  @Get(':id')
  @RequirePermission(PERMISSION.USER.READ)
  @ApiOperation({ summary: 'Get user by ID' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'User ID',
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found' })
  async findOne(@Param() params: UserIdParamDto) {
    const result = await this.userService.findOne(BigInt(params.id));
    return responseSuccess(result, 'Get user successfully');
  }

  // Update User
  @Patch(':id')
  @RequirePermission(PERMISSION.USER.UPDATE)
  @ApiOperation({ summary: 'Update user by ID' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'User ID',
  })
  async update(
    @Param() params: UserIdParamDto,
    @Body() dto: UpdateUserDto,
    @Req() request: { user: { id: bigint } },
  ) {
    const result = await this.userService.update(
      BigInt(params.id),
      dto,
      request.user.id,
    );
    return responseSuccess(result, `Update user #${params.id} successfully`);
  }

  // Delete User
  @Delete(':id')
  @RequirePermission(PERMISSION.USER.DELETE)
  @ApiOperation({ summary: 'Delete user by ID' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '1',
    description: 'User ID',
  })
  async remove(
    @Param() params: UserIdParamDto,
    @Req() request: { user: { id: bigint } },
  ) {
    const result = await this.userService.remove(
      BigInt(params.id),
      request.user.id,
    );
    return responseSuccess(result, `Delete user #${params.id} successfully`);
  }
}
