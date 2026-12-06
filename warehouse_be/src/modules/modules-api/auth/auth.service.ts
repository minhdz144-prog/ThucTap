import {
  AUTH_POLICY,
  QUERY_MODE,
  SORT_ORDER,
  STATUS,
} from '../../../common/constant';

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import {
  TokenService,
  type AccessTokenContext,
} from '../../modules-system/token/token.service';
import { LoginDto } from './dto/login.dto';
import * as bcrypt from 'bcrypt';
import {
  RefreshTokenPayloadDto,
  validateForAuthentication,
  validateForPersistence,
} from '../../../common/validation';
import {
  LoginStatePersistenceDto,
  TokenVersionPersistenceDto,
} from './validation/auth-persistence.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  private createAccessTokenContext(
    account: {
      id: bigint;
      username: string | null;
      email: string;
    },
    user: Awaited<ReturnType<AuthService['profile']>>,
  ): AccessTokenContext {
    const roles = new Set(
      user.assignments.map((assignment) => assignment.role),
    );
    const warehouseIds = new Set(
      user.assignments.map((assignment) => assignment.warehouseId),
    );

    // Keep scalar claims unset when active assignments disagree.
    return {
      id: account.id.toString(),
      username: account.username ?? account.email,
      fullName: user.name,
      role: roles.size === 1 ? (roles.values().next().value ?? null) : null,
      warehouseId:
        warehouseIds.size === 1
          ? (warehouseIds.values().next().value ?? null)
          : null,
      permissions: [
        ...new Set(
          user.assignments.flatMap((assignment) => assignment.permissions),
        ),
      ],
    };
  }

  async workingWarehouses(assignments: Array<{ warehouse_id: bigint | null }>) {
    const global = assignments.some(
      (assignment) => assignment.warehouse_id === null,
    );
    const items = await this.prisma.warehouses.findMany({
      where: {
        status: STATUS.ACTIVE,
        ...(global
          ? {}
          : {
              id: {
                in: assignments.flatMap((assignment) =>
                  assignment.warehouse_id === null
                    ? []
                    : [assignment.warehouse_id],
                ),
              },
            }),
      },
      select: { id: true, code: true, name: true },
      orderBy: { code: SORT_ORDER.ASC },
    });
    return items.map((item) => ({ ...item, id: item.id.toString() }));
  }

  async login({ email, password }: LoginDto) {
    const user = await this.prisma.users.findFirst({
      where: { email: { equals: email.trim(), mode: QUERY_MODE.INSENSITIVE } },
    });
    const now = new Date();
    if (
      !user ||
      user.is_deleted ||
      !([STATUS.ACTIVE, STATUS.LOCKED] as readonly string[]).includes(
        user.status ?? '',
      ) ||
      !user.password_hash ||
      (user.status === STATUS.LOCKED && !user.locked_until) ||
      (user.locked_until && user.locked_until > now)
    ) {
      throw new UnauthorizedException(
        'Invalid credentials or account unavailable',
      );
    }
    if (!(await bcrypt.compare(password, user.password_hash))) {
      const failed = user.failed_login_count + 1;
      const persistenceData = validateForPersistence(LoginStatePersistenceDto, {
        failedLoginCount:
          failed >= AUTH_POLICY.MAX_FAILED_LOGIN_ATTEMPTS ? 0 : failed,
        lockedUntil:
          failed >= AUTH_POLICY.MAX_FAILED_LOGIN_ATTEMPTS
            ? new Date(now.getTime() + AUTH_POLICY.LOCK_DURATION_MS)
            : null,
        lastLoginAt: null,
        status:
          failed >= AUTH_POLICY.MAX_FAILED_LOGIN_ATTEMPTS
            ? STATUS.LOCKED
            : STATUS.ACTIVE,
        actorId: user.id,
      });
      await this.prisma.withActor(user.id, (tx) =>
        tx.users.update({
          where: { id: user.id },
          data: {
            failed_login_count: persistenceData.failedLoginCount,
            locked_until: persistenceData.lockedUntil,
            status: persistenceData.status,
            updated_by: persistenceData.actorId,
          },
        }),
      );
      throw new UnauthorizedException(
        'Invalid credentials or account unavailable',
      );
    }
    const userProfile = await this.profile(user.id);
    const tokens = this.tokens.createTokens(
      this.createAccessTokenContext(user, userProfile),
      user.token_version,
    );
    const refreshTokenHash = await bcrypt.hash(
      tokens.refreshToken,
      AUTH_POLICY.BCRYPT_ROUNDS,
    );

    const persistenceData = validateForPersistence(LoginStatePersistenceDto, {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: now,
      status: STATUS.ACTIVE,
      actorId: user.id,
      refreshTokenHash,
    });

    await this.prisma.withActor(user.id, (tx) =>
      tx.users.update({
        where: { id: user.id },
        data: {
          failed_login_count: persistenceData.failedLoginCount,
          locked_until: persistenceData.lockedUntil,
          last_login_at: persistenceData.lastLoginAt,
          status: persistenceData.status,
          refresh_token_hash: persistenceData.refreshTokenHash,
          updated_by: persistenceData.actorId,
        },
      }),
    );

    return {
      ...tokens,
      user: userProfile,
    };
  }

  async refresh(refreshToken: string) {
    let decodedPayload: unknown;
    try {
      decodedPayload = this.tokens.verifyRefreshToken(refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
    const payload = validateForAuthentication(
      RefreshTokenPayloadDto,
      decodedPayload,
      'Invalid refresh token',
    );
    const account = await this.prisma.users.findUnique({
      where: { id: BigInt(payload.userId) },
      select: {
        id: true,
        token_version: true,
        refresh_token_hash: true,
        username: true,
        email: true,
        status: true,
        is_deleted: true,
      },
    });
    if (
      !account ||
      account.is_deleted ||
      account.status !== STATUS.ACTIVE ||
      account.token_version !== payload.tokenVersion ||
      !account.refresh_token_hash
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const isMatch = await bcrypt.compare(
      refreshToken,
      account.refresh_token_hash,
    );
    if (!isMatch) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.profile(BigInt(payload.userId));

    // Token rotation: sinh cặp token mới và lưu hash refresh token mới
    const newTokens = this.tokens.createTokens(
      this.createAccessTokenContext(
        {
          id: BigInt(user.id),
          username: account.username,
          email: account.email,
        },
        user,
      ),
      account.token_version,
    );

    const newRefreshTokenHash = await bcrypt.hash(
      newTokens.refreshToken,
      AUTH_POLICY.BCRYPT_ROUNDS,
    );
    await this.prisma.withActor(account.id, (tx) =>
      tx.users.update({
        where: { id: account.id },
        data: {
          refresh_token_hash: newRefreshTokenHash,
          updated_by: account.id,
        },
      }),
    );

    return {
      ...newTokens,
      user,
    };
  }

  async logout(id: bigint) {
    const persistenceData = validateForPersistence(TokenVersionPersistenceDto, {
      actorId: id,
      refreshTokenHash: null,
    });
    await this.prisma.withActor(id, (tx) =>
      tx.users.update({
        where: { id },
        data: {
          token_version: { increment: 1 },
          refresh_token_hash: null,
          updated_by: persistenceData.actorId,
        },
      }),
    );
  }

  async profile(id: bigint) {
    const user = await this.prisma.users.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        full_name: true,
        avatar: true,
        status: true,
        is_deleted: true,
        user_roles: {
          where: {
            is_active: true,
            OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
            role: { is_active: true },
          },
          include: {
            warehouse: true,
            role: {
              include: {
                role_permissions: {
                  where: { permission: { is_active: true } },
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });
    if (!user || user.is_deleted || user.status !== STATUS.ACTIVE)
      throw new UnauthorizedException();
    return {
      id: user.id.toString(),
      email: user.email,
      name: user.full_name,
      avatar: user.avatar,
      assignments: user.user_roles.map((item) => ({
        role: item.role.code,
        warehouseId: item.warehouse_id?.toString() ?? null,
        warehouse: item.warehouse?.name ?? null,
        permissions: item.role.role_permissions.map(
          (entry) => entry.permission.code,
        ),
      })),
    };
  }
}
