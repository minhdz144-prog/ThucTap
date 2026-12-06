import { Prisma } from '@prisma/client';
import { UomConversionService } from './uom-conversion.service';
const d = (v: string) => new Prisma.Decimal(v);
describe('Fixed UOM precision and unsupported conversion rejection', () => {
  const mapping = (factor: Prisma.Decimal | null, type = 'FIXED') => ({
    uom_id: 1n,
    conversion_type: type,
    factor_to_base: factor,
    is_base: false,
    uom: { code: 'KG' },
    is_active: true,
  });
  function fixture(
    source: ReturnType<typeof mapping>,
    target = mapping(d('1')),
  ) {
    const prisma: any = {
      skus: { findUnique: jest.fn().mockResolvedValue({ sku_code: 'SKU' }) },
      sku_uoms: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(source)
          .mockResolvedValueOnce(target),
      },
    };
    return new UomConversionService(prisma);
  }
  it('rounds exactly at decimal half boundaries', async () => {
    expect(
      (await fixture(mapping(d('1.005'))).convertToBaseQuantity(1, 1, 0.1))
        .baseQuantity,
    ).toBe(0.1005);
  });
  it.each([mapping(null), mapping(d('0')), mapping(d('1'), 'VARIABLE')])(
    'rejects invalid or variable factors %p',
    async (source) => {
      await expect(
        fixture(source).convertToBaseQuantity(1, 1, 5),
      ).rejects.toThrow();
    },
  );
  it('validates both factors when converting between transaction units', async () => {
    await expect(
      fixture(mapping(d('5')), mapping(null)).convertUom({
        skuId: 1,
        fromUomId: 1,
        toUomId: 2,
        quantity: 2,
      }),
    ).rejects.toThrow();
  });
  it('uses decimal ratios rather than silently falling back to factor 1', async () => {
    expect(
      (
        await fixture(mapping(d('12')), mapping(d('5'))).convertUom({
          skuId: 1,
          fromUomId: 1,
          toUomId: 2,
          quantity: 2,
        })
      ).convertedQuantity,
    ).toBe(4.8);
  });
  it('keeps large IDs and decimal boundaries exact in the new preview contract', async () => {
    const result = await fixture(mapping(d('1'))).convertExact({
      skuId: '9007199254740993',
      fromUomId: '9007199254740995',
      quantity: '99999999999999.9999',
    });
    expect(result.skuId).toBe('9007199254740993');
    expect(result.fromUomId).toBe('9007199254740995');
    expect(result.convertedQuantity).toBe('99999999999999.9999');
    expect(
      (
        await fixture(mapping(d('1.005'))).convertExact({
          skuId: '1',
          fromUomId: '1',
          quantity: '0.1',
        })
      ).convertedQuantity,
    ).toBe('0.1005');
    await expect(
      fixture(mapping(d('1'))).convertExact({
        skuId: '1',
        fromUomId: '1',
        quantity: '0.00001',
      }),
    ).rejects.toThrow();
  });
});
