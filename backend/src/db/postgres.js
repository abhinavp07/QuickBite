import pg from 'pg';
import { pgConnectionString } from './config.js';
import * as Q from '../queries/common.js';

// Parse NUMERIC as a JS number (all values have 2 decimals).
pg.types.setTypeParser(pg.types.builtins.NUMERIC, parseFloat);
// Keep DATE values as YYYY-MM-DD strings instead of JS Dates.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export const pool = new pg.Pool({
  connectionString: pgConnectionString(),
  max: 10,
  connectionTimeoutMillis: 3000, // fail fast (e.g. health check) when Postgres is down
  idleTimeoutMillis: 30000,
});

// An idle client losing its connection must not crash the server.
pool.on('error', (err) => console.error(`PostgreSQL pool error: ${err.message}`));

export const query = (text, params) => pool.query(text, params);

// Runs fn(client) in a transaction; rolls back if it throws.
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query(Q.BEGIN);
    const result = await fn(client);
    await client.query(Q.COMMIT);
    return result;
  } catch (err) {
    await client.query(Q.ROLLBACK).catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export const closePostgres = () => pool.end();
