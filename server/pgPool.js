/** @param {string} connectionString */
export function postgresPoolOptions(connectionString) {
  const sslRequired =
    /(?:^|[?&])sslmode=(?:require|verify-full|prefer)(?:&|$)/i.test(connectionString) ||
    /\.supabase\.(?:co|com)/i.test(connectionString) ||
    /\.neon\.tech/i.test(connectionString);

  /** @type {import('pg').PoolConfig} */
  const config = {
    connectionString,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };

  if (sslRequired) {
    config.ssl = { rejectUnauthorized: false };
  }

  return config;
}