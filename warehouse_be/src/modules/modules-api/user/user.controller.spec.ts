import { PERMISSION } from '../../../common/constant/permission.constant';
import { PERMISSION_KEY } from '../../../common/decorators/permission.decorator';
import { UserController } from './user.controller';

describe('UserController permissions', () => {
  const permissionFor = (method: keyof UserController) =>
    Reflect.getMetadata(PERMISSION_KEY, UserController.prototype[method]);

  it.each([
    ['create', PERMISSION.USER.CREATE],
    ['findAll', PERMISSION.USER.READ],
    ['findOne', PERMISSION.USER.READ],
    ['roles', PERMISSION.USER.READ],
    ['update', PERMISSION.USER.UPDATE],
    ['assignRole', PERMISSION.USER.UPDATE],
    ['revokeRole', PERMISSION.USER.UPDATE],
    ['lock', PERMISSION.USER.UPDATE],
    ['unlock', PERMISSION.USER.UPDATE],
    ['remove', PERMISSION.USER.DELETE],
  ] as const)('maps %s to %s', (method, permission) => {
    expect(permissionFor(method)).toBe(permission);
  });
});
