import { AUTH_STRATEGY, STATUS } from '../constant';

import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { ACCESS_TOKEN_SECRET } from '../constant/app.constant';
import { PrismaService } from '../../modules/modules-system/prisma/prisma.service';
import {
  AccessTokenPayloadDto,
  validateForAuthentication,
} from '../validation';

@Injectable()
export class ProtectStrategy extends PassportStrategy(
  Strategy,
  AUTH_STRATEGY.PROTECT,
) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: ACCESS_TOKEN_SECRET || '',
    });
  }

  async validate(payload: unknown) {
    const { id, tokenVersion } = validateForAuthentication(
      AccessTokenPayloadDto,
      payload,
      'Invalid access token',
    );
    const user = await this.prisma.users.findUnique({
      where: { id: BigInt(id) },
      select: {
        id: true,
        email: true,
        full_name: true,
        status: true,
        token_version: true,
        is_deleted: true,
        locked_until: true,
        user_roles: {
          where: {
            is_active: true,
            OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
            role: { is_active: true },
          },
          include: {
            role: {
              include: {
                role_permissions: {
                  where: { permission: { is_active: true } },
                  include: { permission: true },
                },
              },
            },
            warehouse: true,
          },
        },
      },
    });
    if (
      !user ||
      user.is_deleted ||
      user.status !== STATUS.ACTIVE ||
      user.token_version !== tokenVersion ||
      (user.locked_until && user.locked_until > new Date())
    )
      return false;
    return user;
  }
}
