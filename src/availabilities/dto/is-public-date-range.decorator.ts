import { registerDecorator } from 'class-validator';
import type { PublicAvailabilityQueryDto } from './public-availability-query.dto.js';
import { isCalendarDate } from './is-calendar-date.decorator.js';

function isValidPublicRange(value: unknown, object: object): boolean {
  const query = object as PublicAvailabilityQueryDto;
  if (typeof value !== 'string' || typeof query.to !== 'string') {
    return false;
  }
  if (!isCalendarDate(value) || !isCalendarDate(query.to)) {
    return false;
  }
  const from = Date.parse(`${value}T00:00:00.000Z`);
  const to = Date.parse(`${query.to}T00:00:00.000Z`);
  if (from > to) return false;
  return (to - from) / 86_400_000 + 1 <= 31;
}

export function IsPublicDateRange(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol) => {
    registerDecorator({
      name: 'isPublicDateRange',
      target: target.constructor,
      propertyName: propertyKey.toString(),
      validator: {
        validate(value: unknown, args) {
          return args ? isValidPublicRange(value, args.object) : false;
        },
        defaultMessage: () =>
          'from et to doivent former une période valide de 31 jours maximum.',
      },
    });
  };
}
