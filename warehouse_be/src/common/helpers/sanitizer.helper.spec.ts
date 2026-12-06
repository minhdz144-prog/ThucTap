import { sanitizeData } from './sanitizer.helper';

describe('SanitizerHelper', () => {
  it('should mask sensitive fields like password and token', () => {
    const input = {
      username: 'john_doe',
      password: 'MySecretPassword123!',
      nested: {
        refreshToken: 'xyz-secret-token',
        email: 'john@example.com',
      },
      tokensList: ['token1', { secret: 'super_secret' }],
    };

    const output = sanitizeData(input) as Record<string, any>;

    expect(output.username).toBe('john_doe');
    expect(output.password).toBe('[REDACTED]');
    expect(output.nested.refreshToken).toBe('[REDACTED]');
    expect(output.nested.email).toBe('john@example.com');
    expect(output.tokensList[1].secret).toBe('[REDACTED]');
  });

  it('should convert BigInt values to string', () => {
    const input = {
      id: BigInt(12345),
      count: 10,
    };

    const output = sanitizeData(input) as Record<string, any>;
    expect(output.id).toBe('12345');
    expect(output.count).toBe(10);
  });
});

describe('Sensitive key normalization', () => {
  it.each([
    'auth_token',
    'authToken',
    'AUTH_TOKEN',
    'auth-token',
    'auth.token',
    'refresh_token_hash',
    'refreshTokenHash',
    'REFRESH-TOKEN-HASH',
    'password_hash',
    'PasswordHash',
  ])('masks %s recursively', (key) => {
    expect(
      sanitizeData({
        [key]: 'fixture-sensitive',
        nested: [{ [key]: 'fixture-sensitive', id: 42n, label: 'keep' }],
      }),
    ).toEqual({
      [key]: '[REDACTED]',
      nested: [{ [key]: '[REDACTED]', id: '42', label: 'keep' }],
    });
  });
});
