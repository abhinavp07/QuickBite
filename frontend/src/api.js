// The only place the frontend talks to the backend. Every page gets its data
// through these helpers (no hard-coded data in the frontend).
//
//   api.get('/restaurants', { cuisine: 'Thai' })      → GET  {VITE_API_URL}/api/restaurants?cuisine=Thai
//   api.post('/orders', { customerId, ... })          → POST with a JSON body
//
// Failed requests throw ApiError with the backend's message
// ({ error: { status, message, details } }).

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status; // 0 = could not reach the API
    this.details = details;
  }
}

// Builds the URL; query values that are undefined, null or '' are left out.
function buildUrl(path, query) {
  const url = new URL(`${API_URL}/api${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  return url;
}

async function request(method, path, { query, body, signal } = {}) {
  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, `Can't reach the API at ${API_URL}. Is the backend running?`);
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError(response.status, `Unexpected response from the API (${response.status}).`);
    }
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error?.message ?? `Request failed (${response.status}).`,
      data?.error?.details,
    );
  }
  return data;
}

export const api = {
  get: (path, query, options) => request('GET', path, { ...options, query }),
  post: (path, body, options) => request('POST', path, { ...options, body }),
  put: (path, body, options) => request('PUT', path, { ...options, body }),
  patch: (path, body, options) => request('PATCH', path, { ...options, body }),
  delete: (path, options) => request('DELETE', path, options),
};
