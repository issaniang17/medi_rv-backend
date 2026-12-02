import { registerDecorator, type ValidationOptions } from 'class-validator';

export function isCalendarDate(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.startsWith('0000-') ||
    !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)
  ) {
    return false;
  }
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === value
  );
}

export function IsCalendarDate(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return (target: object, propertyKey: string | symbol) => {
    registerDecorator({
      name: 'isCalendarDate',
      target: target.constructor,
      propertyName: propertyKey.toString(),
      options: validationOptions,
      validator: {
        validate: isCalendarDate,
        defaultMessage: () =>
          'La date doit être une date réelle au format YYYY-MM-DD.',
      },
    });
  };
}
