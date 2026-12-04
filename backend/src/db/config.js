// Connection settings, read from environment variables. Used by the backend
// (src/db/postgres.js, src/db/mongo.js) and by the seed/explain scripts in
// /scripts, so both connect the same way. This module has no dependencies
// and does not load .env itself: the backend loads it in src/env.js, the
// root npm scripts with node --env-file-if-exists.

// HTTP server: port and the browser origins allowed by CORS
// (comma-separated; the Vite dev server by default).
export function serverSettings() {
  return {
    port: Number(process.env.PORT ?? 4000),
    corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()),
    production: process.env.NODE_ENV === 'production',
    // Time zone that dashboard dates ("2026-11-20", day/week buckets) refer to.
    timeZone: process.env.APP_TIMEZONE ?? 'America/New_York',
  };
}

// Administrator users for the "Acting as" switcher. The design doc's schema
// has no admins table, so admins are configured here instead
// (ADMIN_NAMES, comma-separated). Ids are positions in that list, from 1.
export function adminUsers() {
  return (process.env.ADMIN_NAMES ?? 'Platform Admin')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name, i) => ({ adminId: i + 1, name }));
}

// PostgreSQL: DATABASE_URL, or a URL built from POSTGRES_*.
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

// MongoDB: MONGO_URL, or a URL built from MONGO_* (the root user, so
// authSource=admin). The database name is MONGO_DB.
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
