import { ValidationOptions, buildMessage, ValidateBy } from 'class-validator';

export const IsPositiveBigInt = (
  validationOptions?: ValidationOptions,
): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isPositiveBigInt',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'bigint' && value > BigInt(0),
        defaultMessage: buildMessage(
          (prefix) => `${prefix}$property must be a positive bigint`,
          validationOptions,
        ),
      },
    },
    validationOptions,
  );
