const TLS_URL_PARAMETERS = new Set([
  'sslmode',
  'sslcert',
  'sslkey',
  'sslrootcert',
  'sslpassword',
  'sslcrl',
]);

/**
 * Keeps libpq TLS query parameters from overriding the explicit Node TLS options.
 */
export function normalizeDatabaseUrlForTls(connectionString: string): string {
  const url = new URL(connectionString);
  const tlsParameters = [...url.searchParams.keys()].filter((key) =>
    TLS_URL_PARAMETERS.has(key.toLowerCase()),
  );

  for (const key of tlsParameters) {
    url.searchParams.delete(key);
  }

  return url.toString();
}
