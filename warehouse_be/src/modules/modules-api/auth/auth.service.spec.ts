import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import * as bcrypt from 'bcrypt';
import { PERMISSION } from '../../../common/constant/permission.constant';

describe('AuthService', () => {
  const hash = bcrypt.hashSync('correct-password', 4);
  const sampleRefreshToken = 'valid-refresh-token';
  const sampleRefreshTokenHash = bcrypt.hashSync(sampleRefreshToken, 4);

  const baseUser = {
    id: 7n,
    email: 'worker@example.com',
    password_hash: hash,
    status: 'ACTIVE',
    is_deleted: false,
    locked_until: null,
    failed_login_count: 0,
    token_version: 0,
    refresh_token_hash: sampleRefreshTokenHash,
  };

  let prisma: any;
  let tokens: any;
  let service: AuthService;

  beforeEach(() => {
    prisma = {
      users: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue(baseUser),
      },
    };
    prisma.withActor = jest.fn((_actorId, operation) => operation(prisma));
    tokens = {
      createTokens: jest.fn().mockReturnValue({
        accessToken: 'access',
        refreshToken: sampleRefreshToken,
      }),
      verifyRefreshToken: jest.fn(),
    };
    service = new AuthService(prisma, tokens);
  });

  describe('login', () => {
    it('successfully logs in, returns tokens and user profile, and stores hashed refresh token in database', async () => {
      prisma.users.findFirst.mockResolvedValue(baseUser);
      prisma.users.findUnique.mockResolvedValue({
        id: 7n,
        email: baseUser.email,
        full_name: 'Worker',
        avatar: null,
        status: 'ACTIVE',
        is_deleted: false,
        user_roles: [
          {
            warehouse_id: 2n,
            warehouse: { name: 'HCM' },
            role: {
              code: 'RECEIVER',
              role_permissions: [
                { permission: { code: PERMISSION.INBOUND.RECEIVE } },
              ],
            },
          },
        ],
      });

      const result = await service.login({
        email: baseUser.email,
        password: 'correct-password',
      });

      expect(result.accessToken).toBe('access');
      expect(result.refreshToken).toBe(sampleRefreshToken);
      expect(result.user.assignments[0]).toEqual({
        role: 'RECEIVER',
        warehouseId: '2',
        warehouse: 'HCM',
        permissions: [PERMISSION.INBOUND.RECEIVE],
      });

      expect(tokens.createTokens).toHaveBeenCalledWith(
        {
          id: '7',
          username: baseUser.email,
          fullName: 'Worker',
          role: 'RECEIVER',
          warehouseId: '2',
          permissions: [PERMISSION.INBOUND.RECEIVE],
        },
        0,
      );

      // Verify that refresh token was hashed and updated in DB
      expect(prisma.users.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 7n },
          data: expect.objectContaining({
            failed_login_count: 0,
            locked_until: null,
            refresh_token_hash: expect.any(String),
          }),
        }),
      );
    });

    it('throws UnauthorizedException when password does not match', async () => {
      prisma.users.findFirst.mockResolvedValue(baseUser);

      await expect(
        service.login({ email: baseUser.email, password: 'wrong-password' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(prisma.users.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            failed_login_count: 1,
            status: 'ACTIVE',
          }),
        }),
      );
      expect(tokens.createTokens).not.toHaveBeenCalled();
    });

    it('rejects a deleted account before checking its password', async () => {
      prisma.users.findFirst.mockResolvedValue({
        ...baseUser,
        is_deleted: true,
      });
      await expect(
        service.login({ email: baseUser.email, password: 'correct-password' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(tokens.createTokens).not.toHaveBeenCalled();
    });

    it('locks the account for 15 minutes on the fifth failure', async () => {
      prisma.users.findFirst.mockResolvedValue({
        ...baseUser,
        failed_login_count: 4,
      });
      await expect(
        service.login({ email: baseUser.email, password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(prisma.users.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'LOCKED',
            failed_login_count: 0,
            locked_until: expect.any(Date),
          }),
        }),
      );
      expect(tokens.createTokens).not.toHaveBeenCalled();
    });
  });

  it('limits warehouse choices to assignments and allows global assignments to list active warehouses', async () => {
    prisma.warehouses = {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: 2n, code: 'WH2', name: 'Warehouse 2' }]),
    };
    await expect(
      service.workingWarehouses([{ warehouse_id: 2n }]),
    ).resolves.toEqual([{ id: '2', code: 'WH2', name: 'Warehouse 2' }]);
    expect(prisma.warehouses.findMany.mock.calls[0][0].where).toEqual({
      status: 'ACTIVE',
      id: { in: [2n] },
    });
    await service.workingWarehouses([{ warehouse_id: null }]);
    expect(prisma.warehouses.findMany.mock.calls[1][0].where).toEqual({
      status: 'ACTIVE',
    });
    await service.workingWarehouses([]);
    expect(prisma.warehouses.findMany.mock.calls[2][0].where.id.in).toEqual([]);
  });

  describe('refresh', () => {
    it('successfully refreshes token with valid hash and performs token rotation', async () => {
      tokens.verifyRefreshToken.mockReturnValue({
        userId: '7',
        type: 'refresh',
        tokenVersion: 0,
      });

      prisma.users.findUnique
        .mockResolvedValueOnce({
          id: 7n,
          token_version: 0,
          refresh_token_hash: sampleRefreshTokenHash,
          username: 'worker',
          email: 'worker@example.com',
          status: 'ACTIVE',
          is_deleted: false,
        })
        .mockResolvedValueOnce({
          id: 7n,
          email: 'worker@example.com',
          full_name: 'Worker',
          avatar: null,
          status: 'ACTIVE',
          is_deleted: false,
          user_roles: [],
        });

      tokens.createTokens.mockReturnValue({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      });

      const result = await service.refresh(sampleRefreshToken);

      expect(result.accessToken).toBe('new-access-token');
      expect(result.refreshToken).toBe('new-refresh-token');

      // Verify token rotation - update new hashed refresh token into DB
      expect(prisma.users.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 7n },
          data: expect.objectContaining({
            refresh_token_hash: expect.any(String),
          }),
        }),
      );
    });

    it('throws UnauthorizedException when refresh token is expired or invalid JWT', async () => {
      tokens.verifyRefreshToken.mockImplementation(() => {
        throw new Error('jwt expired');
      });

      await expect(service.refresh('expired-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(tokens.createTokens).not.toHaveBeenCalled();
    });

    it('throws UnauthorizedException when token type is not refresh', async () => {
      tokens.verifyRefreshToken.mockReturnValue({
        userId: '7',
        type: 'access',
      });
      await expect(service.refresh('wrong-type')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(tokens.createTokens).not.toHaveBeenCalled();
    });

    it('throws UnauthorizedException when token version does not match', async () => {
      tokens.verifyRefreshToken.mockReturnValue({
        userId: '7',
        type: 'refresh',
        tokenVersion: 0,
      });
      prisma.users.findUnique.mockResolvedValue({
        id: 7n,
        token_version: 1,
        refresh_token_hash: sampleRefreshTokenHash,
        status: 'ACTIVE',
        is_deleted: false,
      });

      await expect(service.refresh(sampleRefreshToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when refresh token hash does not match stored hash', async () => {
      tokens.verifyRefreshToken.mockReturnValue({
        userId: '7',
        type: 'refresh',
        tokenVersion: 0,
      });
      const differentHash = bcrypt.hashSync('another-token', 4);
      prisma.users.findUnique.mockResolvedValue({
        id: 7n,
        token_version: 0,
        refresh_token_hash: differentHash,
        status: 'ACTIVE',
        is_deleted: false,
      });

      await expect(service.refresh(sampleRefreshToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('increments token version and clears refresh_token_hash on logout', async () => {
      await service.logout(7n);
      expect(prisma.users.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            token_version: { increment: 1 },
            refresh_token_hash: null,
          }),
        }),
      );
    });
  });
});
