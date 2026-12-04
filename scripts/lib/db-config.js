// Database connection settings shared by the scripts in scripts/.
// Values come from .env (loaded by the npm scripts with --env-file-if-exists).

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
