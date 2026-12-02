export function isPostgresUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  if ('driverError' in error) {
    return isPostgresUniqueViolation(error.driverError);
  }
  return 'code' in error && error.code === '23505';
}
