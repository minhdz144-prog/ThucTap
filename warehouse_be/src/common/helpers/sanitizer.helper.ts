function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const SENSITIVE_KEYS = new Set(
  [
    'password',
    'password_hash',
    'passwordhash',
    'pass',
    'pwd',
    'oldpassword',
    'newpassword',
    'confirmpassword',
    'currentpassword',
    'token',
    'accesstoken',
    'refreshtoken',
    'refresh_token',
    'refresh_token_hash',
    'secret',
    'authorization',
    'auth_token',
    'bearer',
    'creditcard',
    'cardnumber',
    'cvv',
    'cvc',
  ].map(normalizeKey),
);

/**
 * Recursively masks sensitive fields in objects/arrays and serializes BigInt values safely for JSON storage.
 */
export function sanitizeData(data: unknown): unknown {
  if (data === null || data === undefined) {
    return data;
  }

  if (typeof data === 'bigint') {
    return data.toString();
  }

  if (typeof data === 'function') {
    return undefined;
  }

  if (Array.isArray(data)) {
    return data.map((item) => sanitizeData(item));
  }

  if (typeof data === 'object') {
    const sanitizedObj: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(
      data as Record<string, unknown>,
    )) {
      const normalizedKey = normalizeKey(key);
      if (SENSITIVE_KEYS.has(normalizedKey)) {
        sanitizedObj[key] = '[REDACTED]';
      } else {
        sanitizedObj[key] = sanitizeData(value);
      }
    }

    return sanitizedObj;
  }

  return data;
}

/** Masks query values without changing the request or non-sensitive URL segments. */
export function sanitizeEndpoint(endpoint: string): string {
  const queryIndex = endpoint.indexOf('?');
  if (queryIndex === -1) return endpoint;
  const query = endpoint
    .slice(queryIndex + 1)
    .split('&')
    .map((part) => {
      const key = new URLSearchParams(part).keys().next().value as
        | string
        | undefined;
      return key && SENSITIVE_KEYS.has(normalizeKey(key))
        ? part.split('=')[0] + '=' + encodeURIComponent('[REDACTED]')
        : part;
    })
    .join('&');
  return endpoint.slice(0, queryIndex + 1) + query;
}
