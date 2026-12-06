import { AUTH_STRATEGY, TOKEN_TYPE } from '../../../common/constant';

import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ACCESS_TOKEN_EXPIRES_IN,
  ACCESS_TOKEN_SECRET,
  REFRESH_TOKEN_EXPIRES_IN,
  REFRESH_TOKEN_SECRET,
} from '../../../common/constant/app.constant';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

export interface AccessTokenContext {
  id: string;
  username: string;
  fullName: string | null;
  role: string | null;
  warehouseId: string | null;
  permissions: string[];
}

@Injectable()
export class TokenService {
  constructor(private jwtService: JwtService) {}

  createTokens(context: AccessTokenContext | string, tokenVersion = 0) {
    const ctx: AccessTokenContext =
      typeof context === 'string'
        ? {
            id: context,
            username: context,
            fullName: null,
            role: null,
            warehouseId: null,
            permissions: [],
          }
        : context;

    const accessToken = this.jwtService.sign(
      {
        id: ctx.id,
        username: ctx.username,
        fullName: ctx.fullName,
        role: ctx.role,
        warehouseId: ctx.warehouseId,
        permissions: ctx.permissions,
        type: TOKEN_TYPE.ACCESS,
        tokenVersion,
      },
      {
        secret: ACCESS_TOKEN_SECRET,
        expiresIn: ACCESS_TOKEN_EXPIRES_IN,
      },
    );

    const refreshToken = this.jwtService.sign(
      {
        userId: ctx.id,
        type: TOKEN_TYPE.REFRESH,
        tokenVersion,
      },
      {
        secret: REFRESH_TOKEN_SECRET,
        expiresIn: REFRESH_TOKEN_EXPIRES_IN,
      },
    );

    return {
      accessToken,
      refreshToken,
    };
  }

  verifyAccessToken(accessToken: string, option?: any) {
    const decodeAccessToken = this.jwtService.verify(accessToken, {
      secret: ACCESS_TOKEN_SECRET,
      ...option,
    });
    return decodeAccessToken;
  }

  verifyRefreshToken(refreshToken: string) {
    const decodeRefreshToken = this.jwtService.verify(refreshToken, {
      secret: REFRESH_TOKEN_SECRET,
    });
    return decodeRefreshToken;
  }
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, AUTH_STRATEGY.JWT) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: ACCESS_TOKEN_SECRET,
      ignoreExpiration: false,
    });
  }

  async validate(payload: any) {
    return {
      id: payload.userId,
      role: payload.role,
    };
  }
}
