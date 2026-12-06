import {
  canAssignAccountRole,
  canManageAccountRoles,
} from './user-account-access.helper';

describe('account role management authority', () => {
  const scope = (role: string, warehouseId: bigint | null = 2n) => ({
    role,
    warehouseId,
  });

  it('uses the higher secondary role without discarding old assignments', () => {
    const actor = [scope('RECEIVER'), scope('ADMIN', null)];
    expect(
      canManageAccountRoles(actor, [scope('RECEIVER'), scope('WH_MANAGER')]),
    ).toBe(true);
    expect(canManageAccountRoles(actor, [scope('ADMIN', 3n)])).toBe(false);
  });

  it('requires coverage of every scope for account-wide changes', () => {
    const actor = [scope('WH_MANAGER'), scope('ADMIN', 3n)];
    expect(canManageAccountRoles(actor, [scope('RECEIVER')])).toBe(true);
    expect(canManageAccountRoles(actor, [scope('WH_MANAGER')])).toBe(false);
    expect(canManageAccountRoles(actor, [scope('RECEIVER', null)])).toBe(false);
    expect(
      canManageAccountRoles(actor, [scope('RECEIVER'), scope('VIEWER', 4n)]),
    ).toBe(false);
    expect(canManageAccountRoles(actor, [])).toBe(false);
    expect(canManageAccountRoles([scope('ADMIN', null)], [])).toBe(true);
    expect(canManageAccountRoles([], [])).toBe(false);
  });

  it('does not treat different employee titles or more permissions as seniority', () => {
    expect(canAssignAccountRole([scope('PICKER')], 'RECEIVER', 2n)).toBe(false);
    expect(canAssignAccountRole([scope('CUSTOM_MANAGER')], 'STAFF', 2n)).toBe(
      false,
    );
    expect(
      canAssignAccountRole([scope('ADMIN', null)], 'CUSTOM_EMPLOYEE', 2n),
    ).toBe(true);
    expect(canAssignAccountRole([scope('ADMIN', null)], 'ADMIN', 2n)).toBe(
      false,
    );
  });
});
