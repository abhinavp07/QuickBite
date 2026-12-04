// GET /api/health — checks both databases.
// 200 when both answer, 503 when either doesn't; the body says which.
import { Router } from 'express';
import { query } from '../db/postgres.js';
import { mongoDb } from '../db/mongo.js';
import * as Q from '../queries/common.js';

const router = Router();

// Runs one check, timing it and capturing any error instead of throwing.
async function check(fn) {
  const start = performance.now();
  try {
    await fn();
    return { ok: true, latencyMs: Math.round(performance.now() - start) };
  } catch (err) {
    return { ok: false, error: err.message || err.code || 'unreachable' };
  }
}

router.get('/', async (req, res) => {
  const [postgres, mongo] = await Promise.all([
    check(() => query(Q.PING)),
    check(() => mongoDb.command({ ping: 1 })),
  ]);
  const ok = postgres.ok && mongo.ok;
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'unavailable',
    postgres,
    mongo,
    time: new Date().toISOString(),
  });
});

export default router;
