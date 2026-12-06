import { AUTH_STRATEGY } from '../../../common/constant';
import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { TokenModule } from '../../modules-system/token/token.module';
// đường dẫn đúng tới file ProtectStrategy
import { ProtectStrategy } from '../../../common/protect/protect.strategy';
import { ACCESS_TOKEN_SECRET } from '../../../common/constant/app.constant';
import { JwtModule } from '@nestjs/jwt';
import { JwtStrategy } from '../../modules-system/token/token.service';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: AUTH_STRATEGY.JWT }),
    JwtModule.register({
      secret: ACCESS_TOKEN_SECRET,
      signOptions: { expiresIn: '1d' },
    }),
    TokenModule,
    PassportModule.register({ defaultStrategy: AUTH_STRATEGY.PROTECT }), // Đăng ký passport với strategy mặc định
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, ProtectStrategy],
  exports: [PassportModule, JwtStrategy],
})
export class AuthModule {}
