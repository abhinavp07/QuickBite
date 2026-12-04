// Parsing and validation for query-string and path parameters. Each helper
// returns a clean value or throws HttpError(400) with a message naming the
// parameter. Repeated parameters (?a=1&a=2) arrive as arrays and are rejected.
import { HttpError } from '../middleware/errors.js';

const MAX_INT = 2147483647; // PostgreSQL INTEGER / SERIAL upper bound

// Optional free text: trimmed; missing or blank → null.
export function optionalString(value, name, { maxLength = 100 } = {}) {
  if (value === undefined) return null;
  if (typeof value !== 'string') throw new HttpError(400, `${name} must be a single value.`);
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (trimmed.length > maxLength) {
    throw new HttpError(400, `${name} must be at most ${maxLength} characters.`);
  }
  return trimmed;
}

// Optional whole number in [min, max]; missing or blank → null.
export function optionalInt(value, name, { min = 1, max = MAX_INT } = {}) {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new HttpError(400, `${name} must be a whole number.`);
  }
  const n = Number(value);
  if (n < min || n > max) throw new HttpError(400, `${name} must be between ${min} and ${max}.`);
  return n;
}

// Required positive id (path parameters such as :id).
export function requireId(value, name = 'id') {
  const n = optionalInt(value, name, { min: 1, max: MAX_INT });
  if (n === null) throw new HttpError(400, `${name} is required.`);
  return n;
}

// Optional "true" / "false"; missing → defaultValue.
export function optionalBoolean(value, name, defaultValue = false) {
  if (value === undefined || value === '') return defaultValue;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new HttpError(400, `${name} must be true or false.`);
}

// Escapes LIKE / ILIKE wildcards so user text matches literally. The SQL
// must declare ESCAPE '\'.
export const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');
