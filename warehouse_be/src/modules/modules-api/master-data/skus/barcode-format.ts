import {
  BARCODE_FORMAT,
  BarcodeFormat,
  FIELD_LENGTH,
  VALIDATION_PATTERN,
} from '../../../../common/constant';
export type { BarcodeFormat } from '../../../../common/constant';

export function validateBarcodeValue(
  value: string,
  format: BarcodeFormat,
): string | null {
  if (!value || value.length > FIELD_LENGTH.CODE)
    return 'Mã vạch phải có từ 1 đến 100 ký tự.';

  if (format === BARCODE_FORMAT.EAN13) {
    if (!VALIDATION_PATTERN.EAN13.test(value))
      return 'EAN13 phải gồm đúng 13 chữ số.';
    const sum = [...value.slice(0, 12)].reduce(
      (total, digit, index) =>
        total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    );
    if ((10 - (sum % 10)) % 10 !== Number(value[12])) {
      return 'Số kiểm tra của EAN13 không hợp lệ.';
    }
  }

  if (
    format === BARCODE_FORMAT.CODE128 &&
    !VALIDATION_PATTERN.PRINTABLE_ASCII.test(value)
  ) {
    return 'CODE128 chỉ nhận ký tự ASCII có thể in (chữ, số và ký hiệu).';
  }

  if (
    format === BARCODE_FORMAT.QR &&
    [...value].some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    })
  ) {
    return 'QR không nhận ký tự điều khiển hoặc xuống dòng.';
  }

  return null;
}
