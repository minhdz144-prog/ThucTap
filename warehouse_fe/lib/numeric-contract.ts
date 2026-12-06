/** Boundary adapters: never turn an unsafe legacy number into a seemingly exact string. */
export function identifierText(value: string | number): string {
  if (typeof value === 'number' && !Number.isSafeInteger(value))
    throw new Error('ID legacy vượt giới hạn an toàn.');
  const text = String(value);
  if (!/^[1-9]\d{0,18}$/.test(text) || BigInt(text) > BigInt('9223372036854775807'))
    throw new Error('ID không hợp lệ.');
  return text;
}
export function decimalText(value: string | number, scale = 4, precision = 18): string {
  if (
    typeof value === 'number' &&
    (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
  )
    throw new Error('Decimal legacy vượt giới hạn an toàn.');
  const text = String(value).trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) throw new Error('Số thập phân không hợp lệ.');
  const integer = match[2].replace(/^0+(?=\d)/, '');
  const fraction = (match[3] ?? '').replace(/0+$/, '');
  if (fraction.length > scale || integer.length > precision - scale)
    throw new Error(`Số thập phân vượt precision ${precision}, scale ${scale}.`);
  const zero = integer === '0' && !fraction;
  return `${zero ? '' : match[1]}${integer}${fraction ? `.${fraction}` : ''}`;
}
export function positiveQuantityText(value: string | number) {
  const text = decimalText(value);
  if (text === '0' || text.startsWith('-')) throw new Error('Số lượng phải lớn hơn 0.');
  return text;
}

function decimalUnits(value: string | number, scale: number): bigint {
  const text = decimalText(value, scale);
  const negative = text.startsWith('-');
  const [integer, fraction = ''] = text.replace(/^-/, '').split('.');
  const units = BigInt(integer + fraction.padEnd(scale, '0'));
  return negative ? -units : units;
}

export function compareDecimalText(left: string | number, right: string | number, scale = 4) {
  const a = decimalUnits(left, scale),
    b = decimalUnits(right, scale);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function subtractDecimalText(left: string | number, right: string | number, scale = 4) {
  const value = decimalUnits(left, scale) - decimalUnits(right, scale);
  if (scale === 0) return decimalText(value.toString(), 0);
  const digits = (value < BigInt(0) ? -value : value).toString().padStart(scale + 1, '0');
  return decimalText(
    `${value < BigInt(0) ? '-' : ''}${digits.slice(0, -scale)}.${digits.slice(-scale)}`,
    scale
  );
}

/** Compatibility boundary: reject lossy values until the consumer accepts decimal text. */
export function legacyDecimalNumber(value: string | number, scale = 4) {
  const exact = decimalText(value, scale);
  const numeric = Number(exact);
  if (
    !Number.isFinite(numeric) ||
    decimalText(numeric, scale) !== exact ||
    decimalText(numeric.toFixed(scale), scale) !== exact
  )
    throw new Error('Giá trị vượt độ chính xác của màn hình hiện tại; không tự làm tròn.');
  return numeric;
}
export function legacyIdentifierNumber(value: string | number) {
  const exact = identifierText(value),
    numeric = Number(exact);
  if (!Number.isSafeInteger(numeric))
    throw new Error('ID vượt giới hạn consumer legacy; không tự làm tròn.');
  return numeric;
}

const decimalFormats = new Map<string, { whole: Intl.NumberFormat; separator: string }>();
/** Format exact decimal text without converting its value to a floating-point number. */
export function formatDecimalText(value: string | number, locale = 'vi-VN') {
  const text = decimalText(value);
  let format = decimalFormats.get(locale);
  if (!format) {
    format = {
      whole: new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }),
      separator:
        new Intl.NumberFormat(locale).formatToParts(1.1).find((part) => part.type === 'decimal')
          ?.value ?? '.',
    };
    decimalFormats.set(locale, format);
  }
  const [whole, fraction] = text.replace(/^-/, '').split('.');
  return `${text.startsWith('-') ? '-' : ''}${format.whole.format(BigInt(whole))}${fraction ? format.separator + fraction : ''}`;
}
