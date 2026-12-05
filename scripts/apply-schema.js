import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { pgConnectionString } from '../backend/src/db/config.js';

const SCHEMA_FILE = fileURLToPath(new URL('../database/sql/01_schema.sql', import.meta.url));

const client = new pg.Client({ connectionString: pgConnectionString() });
try {
  await client.connect();
  await client.query(fs.readFileSync(SCHEMA_FILE, 'utf8'));
  const { rows } = await client.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name`);
  console.log(`Schema applied: ${rows.length} tables (${rows.map((r) => r.table_name).join(', ')}).`);
} catch (err) {
  // ECONNREFUSED on localhost can be an AggregateError with an empty message.
  const reason = err.message || err.errors?.map((e) => e.message).join('; ') || err.code;
  console.error(`Applying the schema failed: ${reason}`);
  if (err.code === 'ECONNREFUSED') console.error('Is PostgreSQL running? Start it with: docker compose up -d');
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
