import { mapDatabaseUserToResponse } from './user-response.mapper';

describe('user response mapper', () => {
  it('creates the public camelCase shape without sensitive fields', () => {
    const date = new Date('2026-10-01T00:00:00.000Z');
    const databaseUser = {
      id: 7n,
      username: 'receiver',
      full_name: 'Warehouse Receiver',
      email: 'receiver@example.com',
      password_hash: 'must-not-leak',
      phone: null,
      gender: null,
      birth_day: null,
      avatar: null,
      status: 'ACTIVE',
      created_at: date,
      updated_at: date,
      user_roles: [
        {
          id: 11n,
          warehouse_id: 3n,
          is_active: true,
          expires_at: null,
          role: { code: 'RECEIVER', name: 'Receiver', is_active: true },
          warehouse: { code: 'HCM', name: 'HCM Warehouse' },
        },
      ],
    } as unknown as Parameters<typeof mapDatabaseUserToResponse>[0];

    const result = mapDatabaseUserToResponse(databaseUser);

    expect(result).toMatchObject({
      id: '7',
      fullName: 'Warehouse Receiver',
      birthDay: null,
      createdAt: date.toISOString(),
      roles: [
        {
          id: '11',
          roleCode: 'RECEIVER',
          warehouseId: '3',
          isActive: true,
        },
      ],
    });
    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('password_hash');
    databaseUser.user_roles[0].role.is_active = false;
    expect(mapDatabaseUserToResponse(databaseUser).roles[0].isActive).toBe(
      false,
    );
  });
});
