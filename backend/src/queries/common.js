export const PING = `SELECT 1 AS ok;`;

// Requirement: supports CUD #1 — "Place order (transaction)".
export const BEGIN = `BEGIN;`;
export const COMMIT = `COMMIT;`;
export const ROLLBACK = `ROLLBACK;`;
