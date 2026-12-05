export function serverSettings() {
  return {
    port: Number(process.env.PORT ?? 4000),
    corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()),
    production: process.env.NODE_ENV === 'production',
    // Time zone that dashboard dates ("2026-11-20", day/week buckets) refer to.
    timeZone: process.env.APP_TIMEZONE ?? 'America/New_York',
  };
}

export function adminUsers() {
  return (process.env.ADMIN_NAMES ?? 'Platform Admin')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name, i) => ({ adminId: i + 1, name }));
}

export function pgConnectionString() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const { POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB } = process.env;
  if (!POSTGRES_USER || !POSTGRES_PASSWORD || !POSTGRES_DB) {
    throw new Error('No database settings found. Copy .env.example to .env (or set DATABASE_URL).');
  }
  const host = process.env.POSTGRES_HOST ?? 'localhost';
  const port = process.env.POSTGRES_PORT ?? '5432';
  return `postgres://${encodeURIComponent(POSTGRES_USER)}:${encodeURIComponent(POSTGRES_PASSWORD)}`
    + `@${host}:${port}/${encodeURIComponent(POSTGRES_DB)}`;
}

export function mongoSettings() {
  const dbName = process.env.MONGO_DB ?? 'quickbite';
  if (process.env.MONGO_URL) return { url: process.env.MONGO_URL, dbName };
  const { MONGO_USER, MONGO_PASSWORD } = process.env;
  if (!MONGO_USER || !MONGO_PASSWORD) {
    throw new Error('No MongoDB settings found. Copy .env.example to .env (or set MONGO_URL).');
  }
  const host = process.env.MONGO_HOST ?? 'localhost';
  const port = process.env.MONGO_PORT ?? '27017';
  const url = `mongodb://${encodeURIComponent(MONGO_USER)}:${encodeURIComponent(MONGO_PASSWORD)}`
    + `@${host}:${port}/?authSource=admin`;
  return { url, dbName };
}
