import { BadRequestException } from '@nestjs/common';

export const EXPORT_ROW_LIMIT = 50_000;
export function assertExportSize(total: number) {
  if (total > EXPORT_ROW_LIMIT)
    throw new BadRequestException(
      `Có ${total} dòng; giới hạn mỗi lần xuất là ${EXPORT_ROW_LIMIT}. Thu hẹp bộ lọc để xuất đầy đủ, không bị cắt dữ liệu.`,
    );
}
/** Quote every cell; prevent spreadsheet formula execution from user-controlled text. */
export function csvCell(
  value: string | number | null | undefined,
  numeric = false,
) {
  let text = value == null ? '' : String(value);
  if (!numeric && /^[\s\uFEFF]*[=+\-@]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}
export function csvDocument(
  headers: string[],
  rows: Array<Array<string | number | null>>,
  numericColumns: number[] = [],
) {
  return (
    '\uFEFF' +
    [
      headers.map((h) => csvCell(h)).join(','),
      ...rows.map((row) =>
        row
          .map((cell, index) => csvCell(cell, numericColumns.includes(index)))
          .join(','),
      ),
    ].join('\r\n') +
    '\r\n'
  );
}
