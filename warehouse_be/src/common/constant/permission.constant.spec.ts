import {
  PERMISSION,
  PERMISSION_CODE_PATTERN,
  PERMISSION_CODES,
  PERMISSION_DEFINITIONS,
} from './permission.constant';

describe('permission catalog', () => {
  it('seeds every permission declared for application features', () => {
    const declaredCodes = Object.values(PERMISSION).flatMap(Object.values);
    expect([...PERMISSION_CODES].sort()).toEqual(declaredCodes.sort());
  });

  it('uses the MODULE.ACTION format for every permission', () => {
    for (const definition of PERMISSION_DEFINITIONS) {
      expect(definition.code).toMatch(PERMISSION_CODE_PATTERN);
      expect(definition.code).toBe(`${definition.module}.${definition.action}`);
    }
  });

  it('does not contain duplicate permission codes', () => {
    expect(new Set(PERMISSION_CODES).size).toBe(PERMISSION_CODES.length);
  });
});
