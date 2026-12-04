// Shared PostgreSQL connection pool. Routes import `query` for single
// statements and `withTransaction` for multi-statement writes (e.g. placing
// an order). All SQL text comes from src/queries/*.js.
import pg from 'pg';
import { pgConnectionString } from './config.js';
import * as Q from '../queries/common.js';

// pg returns NUMERIC (prices, subtotals, fees, tips) as strings to avoid
// precision loss. Our values have 2 decimals and are far below 2^53, so
// parse them as numbers and the API returns JSON numbers.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, parseFloat);
// Keep DATE values as 'YYYY-MM-DD' strings. By default pg turns them into
// JS Dates at local midnight, which serialize as shifted UTC timestamps.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export const pool = new pg.Pool({
  connectionString: pgConnectionString(),
  max: 10,
  connectionTimeoutMillis: 3000, // fail fast (e.g. health check) when Postgres is down
  idleTimeoutMillis: 30000,
});

// An idle client losing its connection must not crash the server.
pool.on('error', (err) => console.error(`PostgreSQL pool error: ${err.message}`));

// Runs one parameterized query on any pooled connection.
export const query = (text, params) => pool.query(text, params);

// Runs fn(client) inside BEGIN/COMMIT on one connection; rolls back and
// rethrows if fn throws, so either every statement applies or none does.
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
