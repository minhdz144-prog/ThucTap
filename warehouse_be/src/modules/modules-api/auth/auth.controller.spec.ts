import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: any;

  beforeEach(() => {
    authService = {
      login: jest.fn(),
      refresh: jest.fn(),
      profile: jest.fn(),
      logout: jest.fn(),
    };
    controller = new AuthController(authService as unknown as AuthService);
  });

  describe('decorators and metadata', () => {
    it('marks login and refresh endpoints as public', () => {
      const isLoginPublic = Reflect.getMetadata(
        IS_PUBLIC_KEY,
        AuthController.prototype.login,
      );
      const isRefreshPublic = Reflect.getMetadata(
        IS_PUBLIC_KEY,
        AuthController.prototype.refresh,
      );

      expect(isLoginPublic).toBe(true);
      expect(isRefreshPublic).toBe(true);
    });

    it('does not mark me and logout endpoints as public', () => {
      const isMePublic = Reflect.getMetadata(
        IS_PUBLIC_KEY,
        AuthController.prototype.me,
      );
      const isLogoutPublic = Reflect.getMetadata(
        IS_PUBLIC_KEY,
        AuthController.prototype.logout,
      );

      expect(isMePublic).toBeUndefined();
      expect(isLogoutPublic).toBeUndefined();
    });
  });

  describe('endpoints logic', () => {
    it('calls authService.login and returns success response', async () => {
      const loginResult = {
        accessToken: 'mock-access',
        refreshToken: 'mock-refresh',
        user: {
          id: '1',
          email: 'admin@freshlink.com',
          name: 'Admin',
          assignments: [],
        },
      };
      authService.login.mockResolvedValue(loginResult);

      const response = await controller.login({
        email: 'admin@freshlink.com',
        password: 'password123',
      });

      expect(authService.login).toHaveBeenCalledWith({
        email: 'admin@freshlink.com',
        password: 'password123',
      });
      expect(response.statusCode).toBe(200);
      expect(response.status).toBe('success');
      expect(response.data).toEqual(loginResult);
    });

    it('calls authService.refresh and returns refreshed tokens', async () => {
      const refreshResult = {
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        user: {
          id: '1',
          email: 'admin@freshlink.com',
          name: 'Admin',
          assignments: [],
        },
      };
      authService.refresh.mockResolvedValue(refreshResult);

      const response = await controller.refresh({
        refreshToken: 'old-refresh-token',
      });

      expect(authService.refresh).toHaveBeenCalledWith('old-refresh-token');
      expect(response.statusCode).toBe(200);
      expect(response.status).toBe('success');
      expect(response.data).toEqual(refreshResult);
    });

    it('calls authService.profile with user ID from request in me endpoint', async () => {
      const profileResult = {
        id: '1',
        email: 'admin@freshlink.com',
        name: 'Admin',
        assignments: [],
      };
      authService.profile.mockResolvedValue(profileResult);

      const response = await controller.me({ user: { id: 1n } });

      expect(authService.profile).toHaveBeenCalledWith(1n);
      expect(response.statusCode).toBe(200);
      expect(response.status).toBe('success');
      expect(response.data).toEqual(profileResult);
    });

    it('calls authService.logout with user ID from request', async () => {
      authService.logout.mockResolvedValue(undefined);

      const response = await controller.logout({ user: { id: 1n } });

      expect(authService.logout).toHaveBeenCalledWith(1n);
      expect(response.statusCode).toBe(200);
      expect(response.status).toBe('success');
      expect(response.data).toBe(true);
    });
  });
});
