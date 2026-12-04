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

// Optional value that must be one of `allowed` (query string); missing → null.
export function optionalEnum(value, name, allowed) {
  const text = optionalString(value, name, { maxLength: 50 });
  if (text !== null && !allowed.includes(text)) {
    throw new HttpError(400, `${name} must be one of: ${allowed.join(', ')}.`);
  }
  return text;
}

// Optional calendar date "YYYY-MM-DD"; missing → null.
export function optionalDate(value, name) {
  const text = optionalString(value, name, { maxLength: 10 });
  if (text === null) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const date = match && new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  if (!date || date.toISOString().slice(0, 10) !== text) {
    throw new HttpError(400, `${name} must be a date in YYYY-MM-DD format.`);
  }
  return text;
}

// "YYYY-MM-DD" plus n days.
export function addDays(dateText, n) {
  const d = new Date(`${dateText}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Today's date "YYYY-MM-DD" in the given IANA time zone.
export const todayIn = (timeZone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());

// ---------------------------------------------------------------------
// JSON body values (already typed by express.json, so numbers must be
// numbers, not numeric strings).
// ---------------------------------------------------------------------

// The request body as an object; anything else is a 400.
export function requireBody(req) {
  const body = req.body;
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be a JSON object.');
  }
  return body;
}

// Required whole number in [min, max].
export function bodyInt(value, name, { min = 1, max = MAX_INT } = {}) {
  if (value === undefined || value === null) throw new HttpError(400, `${name} is required.`);
  if (!Number.isInteger(value)) throw new HttpError(400, `${name} must be a whole number.`);
  if (value < min || value > max) throw new HttpError(400, `${name} must be between ${min} and ${max}.`);
  return value;
}

// Optional money amount in [0, max] with at most 2 decimals; missing → 0.
// Returned as a fixed-point string so PostgreSQL stores it exactly.
export function bodyMoney(value, name, { max = 999.99 } = {}) {
  if (value === undefined || value === null) return '0.00';
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new HttpError(400, `${name} must be a number between 0 and ${max}.`);
  }
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-9) {
    throw new HttpError(400, `${name} can have at most 2 decimal places.`);
  }
  return value.toFixed(2);
}

// Required string that must be one of `allowed`.
export function bodyEnum(value, name, allowed) {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw new HttpError(400, `${name} must be one of: ${allowed.join(', ')}.`);
  }
  return value;
}

// Required non-blank text (trimmed), at most maxLength characters.
export function bodyRequiredText(value, name, { maxLength = 200 } = {}) {
  const text = bodyText(value, name, { maxLength });
  if (text === null) throw new HttpError(400, `${name} is required.`);
  return text;
}

// Required true/false.
export function bodyBoolean(value, name) {
  if (typeof value !== 'boolean') throw new HttpError(400, `${name} must be true or false.`);
  return value;
}

// Required number with at most 2 decimals that fits NUMERIC(8, 2).
// The sign is NOT checked here: the database CHECK constraint enforces
// "price > 0" and the error handler turns a violation into a clear 400.
// Returned as a fixed-point string so PostgreSQL stores it exactly.
export function bodyDecimal(value, name, { maxAbs = 999999.99 } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HttpError(400, `${name} must be a number.`);
  }
  if (Math.abs(value) > maxAbs) throw new HttpError(400, `${name} must be at most ${maxAbs}.`);
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-9) {
    throw new HttpError(400, `${name} can have at most 2 decimal places.`);
  }
  return value.toFixed(2);
}

// Optional short text; missing or blank → null.
export function bodyText(value, name, { maxLength = 200 } = {}) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new HttpError(400, `${name} must be text.`);
  return optionalString(value, name, { maxLength });
}

// Escapes LIKE / ILIKE wildcards so user text matches literally. The SQL
// must declare ESCAPE '\'.
export const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');
