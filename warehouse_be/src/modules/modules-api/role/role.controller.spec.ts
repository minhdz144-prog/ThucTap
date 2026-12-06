import { PERMISSION } from '../../../common/constant/permission.constant';
import { PERMISSION_KEY } from '../../../common/decorators/permission.decorator';
import { RoleController } from './role.controller';

describe('RoleController permissions', () => {
  const permissionFor = (method: keyof RoleController) =>
    Reflect.getMetadata(PERMISSION_KEY, RoleController.prototype[method]);

  it.each([
    ['findAll', PERMISSION.USER.READ],
    ['findOne', PERMISSION.USER.READ],
    ['findPermissions', PERMISSION.USER.READ],
    ['create', [PERMISSION.USER.CREATE, PERMISSION.USER.UPDATE]],
    ['update', PERMISSION.USER.UPDATE],
    ['remove', PERMISSION.USER.UPDATE],
    ['assignPermissions', PERMISSION.USER.UPDATE],
  ] as const)('maps %s to %s', (method, permission) => {
    expect(permissionFor(method)).toEqual(permission);
  });
});
