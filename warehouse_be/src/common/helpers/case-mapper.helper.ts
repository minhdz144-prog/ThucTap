type UnknownRecord = Record<string, unknown>;

export type SnakeToCamelCase<Key extends string> =
  Key extends `${infer Head}_${infer Tail}`
    ? `${Head}${Capitalize<SnakeToCamelCase<Tail>>}`
    : Key;

export type CamelCaseKeys<T> = T extends Date
  ? T
  : T extends readonly (infer Item)[]
    ? CamelCaseKeys<Item>[]
    : T extends UnknownRecord
      ? {
          [Key in keyof T as Key extends string
            ? SnakeToCamelCase<Key>
            : Key]: CamelCaseKeys<T[Key]>;
        }
      : T;

const isPlainObject = (value: unknown): value is UnknownRecord => {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

export const snakeToCamel = (key: string): string =>
  key.replace(/_([a-z0-9])/g, (_, character: string) =>
    character.toUpperCase(),
  );

/**
 * Recursively maps plain objects returned by Prisma from snake_case to
 * camelCase. Dates, Decimal instances, buffers and other class instances are
 * intentionally preserved.
 */
export const mapKeysToCamelCase = <T>(value: T): CamelCaseKeys<T> => {
  if (Array.isArray(value)) {
    return value.map((item) => mapKeysToCamelCase(item)) as CamelCaseKeys<T>;
  }

  if (!isPlainObject(value)) return value as CamelCaseKeys<T>;

  return Object.entries(value).reduce<UnknownRecord>((result, [key, item]) => {
    result[snakeToCamel(key)] = mapKeysToCamelCase(item);
    return result;
  }, {}) as CamelCaseKeys<T>;
};
