// Dashboard data (design doc "Dynamic Outputs" A and B).
//   GET /api/analytics/revenue?restaurantId=&start=&end=&groupBy=day|week
//   GET /api/analytics/top-items?restaurantId=&start=&end=&limit=10
//   GET /api/analytics/driver-leaderboard?start=&end=&rankBy=
//
// start / end: inclusive dates "YYYY-MM-DD" in the app time zone
// (APP_TIMEZONE, default America/New_York). Defaults: end = today, and
// start = the last `days` days ending on end (days defaults to 30; the
// dashboard's 7/30/90-day presets send only days). restaurantId is optional (omit for all restaurants).
// Only delivered orders count. Each response echoes the filters it used.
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

// Parses and checks the filters every analytics endpoint shares.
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
// Requirement: Aggregation #2 (revenue over time) + User query #2 (dashboard date range).
// → { restaurantId, start, end, groupBy, timeZone,
//     totals: { revenue, orders, avgOrderValue, customers },
//     series: [{ periodStart, revenue, orders }] }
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
// Requirement: 3+ table op #2 (sales dashboard / top items) + Aggregation #1 (RANK()).
// → { restaurantId, start, end, timeZone, limit, items: [{ rank, revenueRank, menuItemId,
//     name, category, restaurantId, restaurantName, unitsSold, revenue, orders }] }
router.get('/top-items', async (req, res) => {
  const f = await parseFilters(req);
  const limit = optionalInt(req.query.limit, 'limit', { min: 1, max: 100 }) ?? 10;

  const { rows } = await query(Q.TOP_ITEMS, [f.restaurantId, f.start, f.end, f.timeZone, limit]);
  res.json({ ...f, limit, items: rows });
});

// GET /api/analytics/driver-leaderboard
// Requirement: Aggregation #2 (driver leaderboard; drivers, orders, restaurants).
// rankBy: avgDeliveryMinutes (fastest first, default) | deliveries | tips.
// → { start, end, timeZone, rankBy, drivers: [{ rank, driverId, name, vehicleType, isActive,
//     deliveries, avgDeliveryMinutes, totalTips, avgTip, restaurantsServed, topRestaurant,
//     speedRank, deliveriesRank, tipsRank }] }
router.get('/driver-leaderboard', async (req, res) => {
  const f = await parseFilters(req, { allowRestaurant: false });
  const rankBy = optionalEnum(req.query.rankBy, 'rankBy', ['avgDeliveryMinutes', 'deliveries', 'tips'])
    ?? 'avgDeliveryMinutes';

  const { rows } = await query(Q.DRIVER_LEADERBOARD, [null, f.start, f.end, f.timeZone, rankBy]);
  const { restaurantId, ...filters } = f; // the leaderboard covers all restaurants
  res.json({ ...filters, rankBy, drivers: rows });
});

export default router;
