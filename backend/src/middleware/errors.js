// Central error handling. Route handlers throw (or reject; Express 5 catches
// async errors) and these middlewares turn the error into a JSON response:
//   { "error": { "status": 409, "message": "...", "details": { ... } } }
import { serverSettings } from '../db/config.js';

// Throw this from a route for an expected failure with a specific status,
// e.g. throw new HttpError(404, 'Restaurant not found').
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// PostgreSQL error codes the API can explain to the client. Anything else
// is a 500. https://www.postgresql.org/docs/16/errcodes-appendix.html
const PG_ERRORS = {
  23505: [409, 'A record with that value already exists.'], // unique_violation
  23503: [409, 'This change conflicts with related records.'], // foreign_key_violation
  23514: [400, 'A value is outside the allowed range.'], // check_violation
  23502: [400, 'A required value is missing.'], // not_null_violation
  '22P02': [400, 'A value has the wrong format.'], // invalid_text_representation
};

function toHttpError(err) {
  if (err instanceof HttpError) return err;

  // express.json() could not parse the request body.
  if (err.type === 'entity.parse.failed') return new HttpError(400, 'Request body is not valid JSON.');
  if (err.type === 'entity.too.large') return new HttpError(413, 'Request body is too large.');

  // PostgreSQL constraint and type errors: name the constraint so the
  // client can tell which rule failed (e.g. orders_status_ck).
  if (typeof err.code === 'string' && PG_ERRORS[err.code]) {
    const [status, message] = PG_ERRORS[err.code];
    return new HttpError(status, message, { constraint: err.constraint, column: err.column });
  }

  // MongoDB duplicate key.
  if (err.code === 11000) return new HttpError(409, 'A record with that value already exists.');

  return new HttpError(500, 'Internal server error.');
}

// Any request that reached no route.
export function notFound(req, res, next) {
  next(new HttpError(404, `No route for ${req.method} ${req.originalUrl}`));
}

// Must keep all four parameters: that's how Express recognizes an error handler.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const httpError = toHttpError(err);
  if (httpError.status >= 500) console.error(err);

  const body = { status: httpError.status, message: httpError.message };
  if (httpError.details) body.details = httpError.details;
  // Outside production, include the underlying message of unexpected errors.
  if (httpError.status >= 500 && !serverSettings().production) body.cause = err.message;

  if (res.headersSent) return next(err);
  res.status(httpError.status).json({ error: body });
}
