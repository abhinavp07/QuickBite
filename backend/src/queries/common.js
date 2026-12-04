// General-purpose SQL used by the backend's infrastructure code.

// Requirement: none (infrastructure). Used by GET /api/health to check that
// PostgreSQL accepts queries.
export const PING = `SELECT 1 AS ok;`;

// Requirement: supports CUD #1 "Place order (transaction)" — transaction
// control used by withTransaction() in src/db/postgres.js.
export const BEGIN = `BEGIN;`;
export const COMMIT = `COMMIT;`;
export const ROLLBACK = `ROLLBACK;`;
