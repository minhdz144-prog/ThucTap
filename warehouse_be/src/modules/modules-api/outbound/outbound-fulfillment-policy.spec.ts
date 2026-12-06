import { CreateOutboundOrderDto } from './dto/create-outbound-order.dto';
import { AllocateOutboundDto } from './dto/allocate-outbound.dto';
import { NumericBoundaryValidationPipe } from '../../../common/validation/numeric-boundary.pipe';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { pickingDeadline, allocationShelfLife } from './outbound-schedule';
import {
  substitutionTerms,
  assertSubstitutionManager,
} from './outbound-substitution';
import {
  csvCell,
  csvDocument,
  assertExportSize,
} from '../../../common/helpers/csv.helper';
import type { Order, OrderLine } from './outbound-order';
import type { HandleShortageDto } from './dto/handle-shortage.dto';
import type { Tx } from '../operations/operations-core.service';
const now = new Date('2026-10-12T01:00:00Z');
const original = {
  unit_price: new Prisma.Decimal('100'),
  requested_quantity: new Prisma.Decimal('10'),
  base_quantity: new Prisma.Decimal('10'),
} as OrderLine;
const dto = {
  equivalentFactor: '2',
  customerConfirmation: 'KH-123',
  substitutionReason: 'Hết lô',
  customerConfirmedAt: '2026-10-12T00:00:00Z',
} as HandleShortageDto;
describe('Fulfillment policies', () => {
  it('requires a future timezone deadline before delivery; unset deadline stays optional', () => {
    expect(pickingDeadline(undefined, null, now)).toBeNull();
    expect(
      pickingDeadline(
        '2026-10-13T10:00:00Z',
        '2026-10-13T09:00:00Z',
        now,
      )?.toISOString(),
    ).toBe('2026-10-13T09:00:00.000Z');
    for (const due of [
      '2026-10-13T09:00',
      '2026-10-11T00:00:00Z',
      '2026-10-14T00:00:00Z',
    ])
      expect(() => pickingDeadline('2026-10-13T10:00:00Z', due, now)).toThrow(
        BadRequestException,
      );
    expect(() =>
      pickingDeadline(undefined, '2026-10-13T09:00:00Z', now),
    ).toThrow(BadRequestException);
  });
  it('rejects unsafe legacy route IDs after transformation while leaving exact string IDs intact', async () => {
    const pipe = new NumericBoundaryValidationPipe({ transform: true });
    await expect(
      pipe.transform('9007199254740993', {
        type: 'param',
        data: 'id',
        metatype: Number,
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform('9007199254740993', {
        type: 'param',
        data: 'id',
        metatype: String,
      }),
    ).resolves.toBe('9007199254740993');
  });
  it('inherits the order shelf life unless a line overrides it', () => {
    const order = {
      minimum_shelf_life_days: 3,
      items: [
        { id: 1n, minimum_shelf_life_days: 7 },
        { id: 2n, minimum_shelf_life_days: null },
      ],
    } as Order;
    expect(allocationShelfLife(order, 1n)).toBe(7);
    expect(allocationShelfLife(order, 2n)).toBe(3);
  });
  it('validates customer shelf-life ranges on both order and product DTOs, preserving zero and defaulting blanks', async () => {
    const pipe = new NumericBoundaryValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const base = {
      warehouseId: 1,
      customerName: 'Khách',
      shippingAddress: 'Địa chỉ',
      items: [{ skuId: 1, quantity: '1' }],
    };
    for (const days of [0, 1, 2, 365, '', ' ']) {
      const transformed = (await pipe.transform(
        {
          ...base,
          minimumShelfLifeDays: days,
          items: [{ ...base.items[0], minimumShelfLifeDays: days }],
        },
        { type: 'body', metatype: CreateOutboundOrderDto },
      )) as CreateOutboundOrderDto;
      expect(transformed.minimumShelfLifeDays).toBe(
        typeof days === 'string' ? 2 : days,
      );
      expect(transformed.items[0].minimumShelfLifeDays).toBe(
        typeof days === 'string' ? 2 : days,
      );
    }
    for (const days of [-1, 366, 1.5, 'abc']) {
      await expect(
        pipe.transform(
          {
            ...base,
            items: [{ ...base.items[0], minimumShelfLifeDays: days }],
          },
          { type: 'body', metatype: CreateOutboundOrderDto },
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        pipe.transform(
          { ...base, minimumShelfLifeDays: days },
          { type: 'body', metatype: CreateOutboundOrderDto },
        ),
      ).rejects.toThrow(BadRequestException);
    }
    const trial = (await pipe.transform(
      { warehouseId: 1, minimumShelfLifeDays: 0 },
      { type: 'body', metatype: AllocateOutboundDto },
    )) as AllocateOutboundDto;
    expect(trial.minimumShelfLifeDays).toBe(0);
  });
  it('zero in a product overrides a stricter order without truthy fallback', () => {
    const order = {
      minimum_shelf_life_days: 7,
      items: [{ id: 1n, minimum_shelf_life_days: 0 }],
    } as Order;
    expect(allocationShelfLife(order, 1n)).toBe(0);
  });
  it('preserves original equivalent quantity and value using exact replacement units', () => {
    const terms = substitutionTerms(
      dto,
      original,
      new Prisma.Decimal('3'),
      now,
    );
    expect(terms.replacementQuantity.toString()).toBe('1.5');
    expect(terms.replacementUnitPrice.toString()).toBe('200');
    expect(terms.replacementQuantity.mul(terms.factor).toString()).toBe('3');
    expect(
      terms.replacementQuantity.mul(terms.replacementUnitPrice).toString(),
    ).toBe('300');
  });
  it('rejects missing customer evidence, future confirmation, and indivisible or overflowing quantities', () => {
    expect(() =>
      substitutionTerms(
        { ...dto, equivalentFactor: '3' },
        original,
        new Prisma.Decimal('1'),
        now,
      ),
    ).toThrow(BadRequestException);
    for (const fields of [
      { customerConfirmation: '' },
      { substitutionReason: '' },
      { customerConfirmedAt: '2026-10-14T00:00:00Z' },
      { equivalentFactor: '0' },
      { equivalentFactor: '0.000001' },
    ])
      expect(() =>
        substitutionTerms(
          { ...dto, ...fields },
          original,
          new Prisma.Decimal('99999999999999.9999'),
          now,
        ),
      ).toThrow(BadRequestException);
  });
  it('queries the live scoped managerial role and denies a non-manager', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    await expect(
      assertSubstitutionManager(
        { user_roles: { findFirst } } as unknown as Tx,
        10n,
        2n,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(findFirst.mock.calls[0][0].where).toMatchObject({
      user_id: 10n,
      is_active: true,
      user: { status: 'ACTIVE', is_deleted: false },
    });
    const clauses = JSON.stringify(findFirst.mock.calls[0][0], (_key, value) =>
      typeof value === 'bigint' ? value.toString() : value,
    );
    expect(clauses).toContain('WH_MANAGER');
    expect(clauses).toContain('warehouse_id');
    expect(clauses).toContain('expires_at');
  });
  it('escapes text formula injection and keeps exact numeric CSV values; never silently truncates', () => {
    expect(csvCell('  =SUM(A1)')).toBe('"\'  =SUM(A1)"');
    expect(csvCell('x,"y"\n')).toBe('"x,""y""\n"');
    const csv = csvDocument(['Qty'], [['99999999999999.9999']], [0]);
    expect(csv).toContain('"99999999999999.9999"');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(() => assertExportSize(50001)).toThrow(BadRequestException);
  });
});
