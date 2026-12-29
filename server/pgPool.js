/** @param {string} hostname */
function isSupabaseHost(hostname) {
  return /\.supabase\.(?:co|com)$/i.test(hostname);
}

/**
 * @param {string} connectionString
 * @returns {{ connectionString: string; sslMode: string | null; isSupabase: boolean }}
 */
function parseHostedPostgresUrl(connectionString) {
  const url = new URL(connectionString);
  const sslMode = url.searchParams.get('sslmode')?.toLowerCase() ?? null;
  return { connectionString, sslMode, isSupabase: isSupabaseHost(url.hostname) };
}

/**
 * @param {string} connectionString
 * @param {string[]} keys
 */
function stripConnectionParams(connectionString, keys) {
  const url = new URL(connectionString);
  for (const key of keys) {
    url.searchParams.delete(key);
  }
  const serialized = url.toString();
  return serialized;
}

/** @param {string} connectionString */
export function postgresPoolOptions(connectionString) {
  const parsed = parseHostedPostgresUrl(connectionString);
  const strictVerify = parsed.sslMode === 'verify-full' || parsed.sslMode === 'verify-ca';

  /** @type {import('pg').PoolConfig} */
  const config = {
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };

  if (parsed.isSupabase) {
    config.connectionString = stripConnectionParams(connectionString, ['sslmode', 'ssl', 'supa']);
    if (strictVerify) {
      config.ssl = { rejectUnauthorized: true };
    } else {
      config.ssl = { rejectUnauthorized: false };
    }
    return config;
  }

  config.connectionString = connectionString;
  return config;
}