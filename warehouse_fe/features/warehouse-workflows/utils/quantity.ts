import { legacyDecimalNumber } from '@/lib/numeric-contract';
/** Compare the API's decimal(18,4) values without binary floating point rounding. */
export function scaledQuantity(value: string, signed = false): bigint {
  const text = value.trim();
  if (!(signed ? /^-?\d+(\.\d{1,4})?$/ : /^\d+(\.\d{1,4})?$/).test(text))
    throw new Error('Số lượng phải là số, tối đa 4 chữ số thập phân.');
  const [whole, fraction = ''] = text.replace('-', '').split('.');
  const scaled = BigInt(whole) * BigInt(10000) + BigInt(fraction.padEnd(4, '0'));
  if (scaled >= BigInt(1000000000000000000)) throw new Error('Số lượng vượt giới hạn cho phép.');
  return text.startsWith('-') ? -scaled : scaled;
}
export function quantityNumber(value: string, allowZero = false) {
  const scaled = scaledQuantity(value);
  if (allowZero ? scaled < BigInt(0) : scaled <= BigInt(0))
    throw new Error(allowZero ? 'Số lượng không được âm.' : 'Số lượng phải lớn hơn 0.');
  const n = legacyDecimalNumber(value);
  if (scaledQuantity(String(n)) !== scaled) throw new Error('Số lượng quá lớn để nhập chính xác.');
  return n;
}
export function quantityString(value: bigint) {
  const sign = value < BigInt(0) ? '-' : '';
  const abs = value < BigInt(0) ? -value : value;
  return `${sign}${abs / BigInt(10000)}${abs % BigInt(10000) ? '.' + (abs % BigInt(10000)).toString().padStart(4, '0').replace(/0+$/, '') : ''}`;
}
