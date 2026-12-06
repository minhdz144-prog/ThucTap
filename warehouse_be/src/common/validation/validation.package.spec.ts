import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { IsString, MinLength } from 'class-validator';
import {
  validateForAuthentication,
  validateForPersistence,
} from './validation.package';
import { CreateReservationDto } from '../../modules/modules-api/inventory/dto/create-reservation.dto';
import { RefreshTokenPayloadDto } from './schemas/security-payload.dto';

class PersistenceFixture {
  @IsString()
  @MinLength(2)
  name: string;
}

describe('validation package', () => {
  it('returns a validated persistence instance', () => {
    const result = validateForPersistence(PersistenceFixture, {
      name: 'Valid',
    });

    expect(result).toBeInstanceOf(PersistenceFixture);
    expect(result.name).toBe('Valid');
  });

  it('rejects invalid and unknown persistence fields', () => {
    expect(() =>
      validateForPersistence(PersistenceFixture, {
        name: '',
        legacy_name: 'invalid',
      }),
    ).toThrow(BadRequestException);
  });

  it('accepts camelCase request fields and rejects legacy snake_case fields', async () => {
    const pipe = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const metadata = {
      type: 'body' as const,
      metatype: CreateReservationDto,
      data: undefined,
    };

    await expect(
      pipe.transform(
        {
          inventoryId: 1,
          quantity: 2,
          referenceTypeId: 3,
          referenceId: 'SO-001',
        },
        metadata,
      ),
    ).resolves.toBeInstanceOf(CreateReservationDto);

    await expect(
      pipe.transform(
        {
          inventory_id: 1,
          quantity: 2,
          reference_type_id: 3,
          reference_id: 'SO-001',
        },
        metadata,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('validates decoded JWT fields while allowing standard JWT metadata', () => {
    const result = validateForAuthentication(RefreshTokenPayloadDto, {
      userId: '7',
      type: 'refresh',
      tokenVersion: 1,
      iat: 1,
      exp: 2,
    });

    expect(result).toEqual({
      userId: '7',
      type: 'refresh',
      tokenVersion: 1,
    });
  });
});
