import { decimalText, formatDecimalText } from '@/lib/numeric-contract';
import { quantityString, scaledQuantity } from '@/features/warehouse-workflows/utils/quantity';

function factorUnits(factor: number | string) {
  const text = decimalText(factor, 6);
  const [whole, fraction = ''] = text.split('.');
  const value = BigInt(whole) * BigInt(1000000) + BigInt(fraction.padEnd(6, '0'));
  if (value <= BigInt(0)) throw new Error('Hệ số đơn vị không hợp lệ.');
  return value;
}
export function quantityInBase(value: string, factor: number | string) {
  return quantityString(
    (scaledQuantity(value) * factorUnits(factor) + BigInt(500000)) / BigInt(1000000)
  );
}
/** Round available units down, never promise stock beyond the exact base balance. */
export function availableInUnit(value: string, factor: number | string) {
  return quantityString((scaledQuantity(value) * BigInt(1000000)) / factorUnits(factor));
}
export const stockQuantityLabel = (value: string, unit: string) =>
  `${formatDecimalText(value)} ${unit}`;
