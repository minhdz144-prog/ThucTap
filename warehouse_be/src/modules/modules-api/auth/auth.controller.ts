import { SWAGGER_CONFIG } from '../../../common/constant';
import { Controller, Get, Post, Body, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { responseSuccess } from '../../../common/helpers/response.helper';
import { Public } from '../../../common/decorators/public.decorator';
import { RefreshDto } from './dto/refresh.dto';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { ProtectGuard } from '../../../common/protect/protect.guard';

@ApiTags('Authentication (Xác thực)')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('/login')
  @Public()
  @ApiOperation({ summary: 'Đăng nhập hệ thống & nhận cặp Token' })
  async login(@Body() loginDto: LoginDto) {
    const result = await this.authService.login(loginDto);
    return responseSuccess(result, 'Login successfully');
  }

  @Post('/refresh')
  @Public()
  @ApiOperation({ summary: 'Làm mới token (Token Rotation)' })
  async refresh(@Body() body: RefreshDto) {
    return responseSuccess(
      await this.authService.refresh(body.refreshToken),
      'Token refreshed',
    );
  }

  @Get('/me')
  @UseGuards(ProtectGuard)
  @ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
  @ApiOperation({ summary: 'Lấy thông tin người dùng hiện tại' })
  async me(@Req() request: { user: { id: bigint } }) {
    return responseSuccess(
      await this.authService.profile(request.user.id),
      'Current user',
    );
  }

  @Get('/warehouses')
  @UseGuards(ProtectGuard)
  @ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
  @ApiOperation({ summary: 'Kho làm việc được gán cho người dùng hiện tại' })
  async workingWarehouses(
    @Req()
    request: {
      user: { user_roles: Array<{ warehouse_id: bigint | null }> };
    },
  ) {
    return responseSuccess(
      await this.authService.workingWarehouses(request.user.user_roles),
      'Working warehouses',
    );
  }

  @Post('/logout')
  @UseGuards(ProtectGuard)
  @ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
  @ApiOperation({ summary: 'Đăng xuất khỏi tất cả phiên đăng nhập' })
  async logout(@Req() request: { user: { id: bigint } }) {
    await this.authService.logout(request.user.id);
    return responseSuccess(true, 'Logged out from all sessions');
  }
}
