import {
  ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';

/** Legacy numeric DTOs must reject an unsafe ID after transformation, before a write. */
export class NumericBoundaryValidationPipe extends ValidationPipe {
  async transform(value: unknown, metadata: ArgumentMetadata) {
    const result: unknown = await super.transform(value, metadata);
    const visit = (item: unknown) => {
      if (
        typeof item === 'number' &&
        (!Number.isFinite(item) || Math.abs(item) > Number.MAX_SAFE_INTEGER)
      )
        throw new BadRequestException(
          'Giá trị number vượt giới hạn an toàn; consumer phải sử dụng contract ID/decimal string.',
        );
      if (Array.isArray(item)) item.forEach(visit);
      else if (item && typeof item === 'object' && !(item instanceof Date))
        Object.values(item).forEach(visit);
    };
    visit(result);
    return result;
  }
}
