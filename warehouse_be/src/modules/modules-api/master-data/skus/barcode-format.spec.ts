import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';
import { validateBarcodeValue } from './barcode-format';
import { SkusService } from './skus.service';

describe('barcode validation', () => {
  it('checks EAN13 length, digits and checksum', () => {
    expect(validateBarcodeValue('4006381333931', 'EAN13')).toBeNull();
    expect(validateBarcodeValue('4006381333932', 'EAN13')).toContain(
      'Số kiểm tra',
    );
    expect(validateBarcodeValue('400638133393', 'EAN13')).toContain(
      '13 chữ số',
    );
    expect(validateBarcodeValue('400638133393A', 'EAN13')).toContain(
      '13 chữ số',
    );
  });

  it('accepts printable CODE128 payloads and rejects control or non-ASCII characters', () => {
    expect(validateBarcodeValue('LOT-A01/25', 'CODE128')).toBeNull();
    expect(validateBarcodeValue('LOT\nA01', 'CODE128')).toContain('ASCII');
    expect(validateBarcodeValue('LÔ-A01', 'CODE128')).toContain('ASCII');
  });

  it('accepts QR text and applies the database length limit', () => {
    expect(validateBarcodeValue('https://example.com/lô/123', 'QR')).toBeNull();
    expect(validateBarcodeValue('x'.repeat(101), 'QR')).toContain('100');
    expect(validateBarcodeValue('abc\u0000def', 'QR')).toContain('điều khiển');
  });

  it('rejects a barcode for an inactive or missing SKU–UoM link', async () => {
    const prisma = {
      sku_uoms: { findFirst: jest.fn().mockResolvedValue(null) },
      sku_barcodes: { findUnique: jest.fn() },
      withActor: jest.fn(),
    } as unknown as PrismaService;
    const service = new SkusService(prisma);

    await expect(
      service.createBarcode({
        skuUomId: 1,
        barcode: '4006381333931',
        barcodeType: 'EAN13',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.sku_barcodes.findUnique).not.toHaveBeenCalled();
    expect(prisma.withActor).not.toHaveBeenCalled();
  });
});
