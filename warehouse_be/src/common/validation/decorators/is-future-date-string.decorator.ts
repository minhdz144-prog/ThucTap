import { ValidationOptions, buildMessage, ValidateBy } from 'class-validator';

export const IsFutureDateString = (
  validationOptions?: ValidationOptions,
): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isFutureDateString',
      validator: {
        validate: (value: unknown) => {
          if (typeof value !== 'string') return false;
          const date = new Date(value);
          return !Number.isNaN(date.getTime()) && date.getTime() > Date.now();
        },
        defaultMessage: buildMessage(
          (prefix) => `${prefix}$property must be a valid future date string`,
          validationOptions,
        ),
      },
    },
    validationOptions,
  );
