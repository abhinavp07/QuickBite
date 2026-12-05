import { Router } from 'express';
import { query } from '../db/postgres.js';
import { serverSettings } from '../db/config.js';
import { HttpError } from '../middleware/errors.js';
import * as Q from '../queries/analytics.js';
import { GET_RESTAURANT_ID } from '../queries/menu-items.js';
import {
  optionalInt, optionalDate, optionalEnum, addDays, todayIn,
} from '../utils/validate.js';

const router = Router();

const DEFAULT_RANGE_DAYS = 30;
const MAX_RANGE_DAYS = 731; // two years

async function parseFilters(req, { allowRestaurant = true } = {}) {
  const { timeZone } = serverSettings();
  const restaurantId = allowRestaurant
    ? optionalInt(req.query.restaurantId, 'restaurantId', { min: 1 })
    : null;
  const end = optionalDate(req.query.end, 'end') ?? todayIn(timeZone);
  const days = optionalInt(req.query.days, 'days', { min: 1, max: MAX_RANGE_DAYS }) ?? DEFAULT_RANGE_DAYS;
  const start = optionalDate(req.query.start, 'start') ?? addDays(end, -(days - 1));

  if (start > end) throw new HttpError(400, 'start must be on or before end.');
  const rangeDays = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  if (rangeDays > MAX_RANGE_DAYS) throw new HttpError(400, `The date range can be at most ${MAX_RANGE_DAYS} days.`);

  if (restaurantId !== null) {
    const found = await query(GET_RESTAURANT_ID, [restaurantId]);
    if (found.rowCount === 0) throw new HttpError(404, `Restaurant ${restaurantId} not found.`);
  }
  return { restaurantId, start, end, timeZone };
}

// GET /api/analytics/revenue
router.get('/revenue', async (req, res) => {
  const f = await parseFilters(req);
  const groupBy = optionalEnum(req.query.groupBy, 'groupBy', ['day', 'week']) ?? 'day';
  const params = [f.restaurantId, f.start, f.end, f.timeZone];

  const [series, totals] = await Promise.all([
    query(Q.REVENUE_OVER_TIME, [...params, groupBy]),
    query(Q.REVENUE_TOTALS, params),
  ]);
  res.json({ ...f, groupBy, totals: totals.rows[0], series: series.rows });
});

// GET /api/analytics/top-items
router.get('/top-items', async (req, res) => {
  const f = await parseFilters(req);
  const limit = optionalInt(req.query.limit, 'limit', { min: 1, max: 100 }) ?? 10;

  const { rows } = await query(Q.TOP_ITEMS, [f.restaurantId, f.start, f.end, f.timeZone, limit]);
  res.json({ ...f, limit, items: rows });
});

// GET /api/analytics/driver-leaderboard
router.get('/driver-leaderboard', async (req, res) => {
  const f = await parseFilters(req, { allowRestaurant: false });
  const rankBy = optionalEnum(req.query.rankBy, 'rankBy', ['avgDeliveryMinutes', 'deliveries', 'tips'])
    ?? 'avgDeliveryMinutes';

  const { rows } = await query(Q.DRIVER_LEADERBOARD, [null, f.start, f.end, f.timeZone, rankBy]);
  const { restaurantId, ...filters } = f;
  res.json({ ...filters, rankBy, drivers: rows });
});

export default router;
