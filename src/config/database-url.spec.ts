import { normalizeDatabaseUrlForTls } from './database-url.js';

describe('normalizeDatabaseUrlForTls', () => {
  it('removes connection-string TLS overrides while preserving unrelated parameters', () => {
    const result = new URL(
      normalizeDatabaseUrlForTls(
        'postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require&sslrootcert=cert.pem&application_name=medi-rdv',
      ),
    );

    expect(result.searchParams.has('sslmode')).toBe(false);
    expect(result.searchParams.has('sslrootcert')).toBe(false);
    expect(result.searchParams.get('application_name')).toBe('medi-rdv');
  });
});
