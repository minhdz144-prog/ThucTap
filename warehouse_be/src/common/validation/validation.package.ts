import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { ValidationError, validateSync } from 'class-validator';

export interface PersistenceValidationError {
  field: string;
  messages: string[];
}

const flattenErrors = (
  errors: ValidationError[],
  parent = '',
): PersistenceValidationError[] =>
  errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const current = error.constraints
      ? [{ field, messages: Object.values(error.constraints) }]
      : [];
    return [...current, ...flattenErrors(error.children ?? [], field)];
  });

/**
 * Validates the normalized camelCase payload immediately before it is mapped
 * to a Prisma snake_case write object.
 */
const validateData = <T extends object>(
  schema: ClassConstructor<T>,
  payload: unknown,
  forbidNonWhitelisted: boolean,
): { instance: T; errors: PersistenceValidationError[] } => {
  const instance = plainToInstance(schema, payload);
  const errors = validateSync(instance, {
    whitelist: true,
    forbidNonWhitelisted,
    forbidUnknownValues: true,
    stopAtFirstError: false,
  });

  return { instance, errors: flattenErrors(errors) };
};

export const validateForPersistence = <T extends object>(
  schema: ClassConstructor<T>,
  payload: unknown,
): T => {
  const { instance, errors } = validateData(schema, payload, true);

  if (errors.length > 0)
    throw new BadRequestException({
      message: 'Data is invalid before persistence',
      errors,
    });

  return instance;
};

export const validateForAuthentication = <T extends object>(
  schema: ClassConstructor<T>,
  payload: unknown,
  message = 'Invalid authentication data',
): T => {
  const { instance, errors } = validateData(schema, payload, false);

  if (errors.length > 0) throw new UnauthorizedException(message);

  return instance;
};

export const validateForAuthorization = <T extends object>(
  schema: ClassConstructor<T>,
  payload: unknown,
  message = 'Invalid authorization context',
): T => {
  const { instance, errors } = validateData(schema, payload, false);

  if (errors.length > 0) throw new ForbiddenException(message);

  return instance;
};
