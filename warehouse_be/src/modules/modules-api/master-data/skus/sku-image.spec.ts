import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { validateSync } from 'class-validator';
import { PrismaService } from '../../../modules-system/prisma/prisma.service';
import { CreateSkuDto, UpdateSkuDto } from '../dto/sku-barcode.dto';
import { SkusService } from './skus.service';

const IMAGE_URL =
  'https://res.cloudinary.com/wms-test/image/upload/v123/mini-wms/skus/apple.png';

describe('SKU dimension precision', () => {
  it.each([CreateSkuDto, UpdateSkuDto])(
    'preserves six decimal places for %p',
    (Dto) => {
      const dto = Object.assign(new Dto(), {
        skuCode: 'TEST',
        name: 'Test SKU',
        weightPerBaseUnit: 0.123456,
        volumePerBaseUnit: 0.000001,
      });
      expect(validateSync(dto)).toEqual([]);
      dto.weightPerBaseUnit = 0.1234567;
      dto.volumePerBaseUnit = 0.1234567;
      expect(
        validateSync(dto)
          .map((error) => error.property)
          .sort(),
      ).toEqual(['volumePerBaseUnit', 'weightPerBaseUnit']);
    },
  );
});
const invalidUrls: unknown[] = [
  'http://res.cloudinary.com/wms-test/image/upload/a.png',
  'https://example.com/wms-test/image/upload/a.png',
  'https://res.cloudinary.com.evil.com/wms-test/image/upload/a.png',
  'https://res.cloudinary.com/other/image/upload/a.png',
  'https://res.cloudinary.com/wms-test/video/upload/a.png',
  'https://res.cloudinary.com/wms-test/image/fetch/a.png',
  'https://user:pass@res.cloudinary.com/wms-test/image/upload/a.png',
  `${IMAGE_URL}?other=1`,
  `${IMAGE_URL}#fragment`,
  'https://res.cloudinary.com/wms-test/image/upload/a.svg',
  `${IMAGE_URL}\n`,
  `https://res.cloudinary.com/wms-test/image/upload/${'a'.repeat(2048)}.png`,
  '',
  123,
  {},
  ['https://example.com/a.png'],
];

describe('SKU image validation at both boundaries', () => {
  const previousCloud = process.env.CLOUDINARY_CLOUD_NAME;
  beforeAll(() => {
    process.env.CLOUDINARY_CLOUD_NAME = 'wms-test';
  });
  afterAll(() => {
    if (previousCloud === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = previousCloud;
  });

  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const validateRequest = (payload: object, metatype = UpdateSkuDto) =>
    pipe.transform(payload, { type: 'body', metatype });

  it.each(invalidUrls)(
    'rejects invalid URL at the HTTP boundary: %j',
    async (imageUrl) => {
      await expect(validateRequest({ imageUrl })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(
        validateRequest(
          { skuCode: 'SKU-1', name: 'Apple', imageUrl },
          CreateSkuDto,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it.each([IMAGE_URL, null, undefined])(
    'accepts optional image URL: %j',
    async (imageUrl) => {
      await expect(validateRequest({ imageUrl })).resolves.toBeDefined();
    },
  );

  it('fails closed when a cloud name is not configured', async () => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    try {
      await expect(
        validateRequest({ imageUrl: IMAGE_URL }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(validateRequest({ imageUrl: null })).resolves.toBeDefined();
    } finally {
      process.env.CLOUDINARY_CLOUD_NAME = 'wms-test';
    }
  });

  function fixture() {
    const record = {
      id: 1n,
      sku_code: 'SKU-1',
      name: 'Apple',
      image_url: IMAGE_URL,
      status: 'ACTIVE',
      category_id: null,
    };
    const tx = {
      skus: {
        findUniqueOrThrow: jest.fn().mockImplementation(() =>
          Promise.resolve({
            ...record,
            ...tx.skus.create.mock.calls.at(-1)?.[0].data,
          }),
        ),
        create: jest
          .fn()
          .mockImplementation(({ data }: { data: object }) =>
            Promise.resolve({ ...record, ...data }),
          ),
        update: jest
          .fn()
          .mockImplementation(({ data }: { data: object }) =>
            Promise.resolve({ ...record, ...data }),
          ),
      },
      sku_uoms: { create: jest.fn().mockResolvedValue({ id: 1n }) },
    };
    const prisma = {
      uoms: {
        findUnique: jest.fn().mockResolvedValue({ id: 1n, is_active: true }),
      },
      skus: { findUnique: jest.fn().mockResolvedValue(null) },
      currentActorId: jest.fn().mockReturnValue(1000n),
      withActor: jest
        .fn()
        .mockImplementation(
          (_actor: bigint, operation: (transaction: typeof tx) => unknown) =>
            operation(tx),
        ),
    };
    const service = new SkusService(prisma as unknown as PrismaService);
    return { service, prisma, tx, record };
  }

  it.each(invalidUrls)(
    'rejects URL before persistence when bypassing HTTP: %j',
    async (imageUrl) => {
      const { service, prisma, tx } = fixture();
      await expect(
        service.createSku({
          skuCode: 'SKU-1',
          name: 'Apple',
          imageUrl,
        } as CreateSkuDto),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.updateSku(1, { imageUrl } as UpdateSkuDto),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.withActor).not.toHaveBeenCalled();
      expect(tx.skus.create).not.toHaveBeenCalled();
      expect(tx.skus.update).not.toHaveBeenCalled();
    },
  );

  it('persists a valid URL and returns it in the SKU response', async () => {
    const { service, tx } = fixture();
    const result = await service.createSku({
      skuCode: 'SKU-1',
      name: 'Apple',
      uomId: 1,
      imageUrl: IMAGE_URL,
    });
    expect(tx.skus.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ image_url: IMAGE_URL }),
      }),
    );
    expect(result.imageUrl).toBe(IMAGE_URL);
  });

  it.each([IMAGE_URL, null, undefined])(
    'maps update URL without losing null/omission semantics: %j',
    async (imageUrl) => {
      const { service, tx, prisma, record } = fixture();
      prisma.skus.findUnique.mockResolvedValue(record as never);
      await service.updateSku(1, { imageUrl });
      expect(tx.skus.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ image_url: imageUrl }),
        }),
      );
    },
  );
});
