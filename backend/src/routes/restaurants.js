import { Router } from 'express';
import { query } from '../db/postgres.js';
import { reviews } from '../db/mongo.js';
import { HttpError } from '../middleware/errors.js';
import * as Q from '../queries/restaurants.js';
import { ratingSummaryPipeline } from '../queries/reviews.mongo.js';
import { createMenuItem } from './menuItems.js';
import { listRestaurantReviews, restaurantReviewInsights } from './reviews.js';
import { listRestaurantOrders } from './orders.js';
import {
  optionalString, optionalInt, optionalBoolean, requireId, escapeLike,
} from '../utils/validate.js';

const router = Router();

async function ratingsByRestaurant(restaurantIds) {
  if (restaurantIds.length === 0) return new Map();
  try {
    const rows = await reviews.aggregate(ratingSummaryPipeline(restaurantIds)).toArray();
    return new Map(rows.map((r) => [r.restaurantId, r]));
  } catch (err) {
    console.error(`Ratings unavailable: ${err.message}`);
    return null;
  }
}

// GET /api/restaurants?search=&cuisine=&priceTier=
router.get('/', async (req, res) => {
  const search = optionalString(req.query.search, 'search', { maxLength: 100 });
  const cuisine = optionalString(req.query.cuisine, 'cuisine', { maxLength: 50 });
  const priceTier = optionalInt(req.query.priceTier, 'priceTier', { min: 1, max: 4 });

  const { rows } = await query(Q.SEARCH_RESTAURANTS, [
    search === null ? null : escapeLike(search),
    cuisine,
    priceTier,
  ]);

  const ratings = await ratingsByRestaurant(rows.map((r) => r.restaurantId));
  res.json(rows.map((r) => {
    const rating = ratings?.get(r.restaurantId);
    return {
      ...r,
      avgRating: rating?.avgRating ?? null,
      reviewCount: ratings ? (rating?.reviewCount ?? 0) : null,
    };
  }));
});

// GET /api/restaurants/:id/menu?includeUnavailable=false
router.get('/:id/menu', async (req, res) => {
  const restaurantId = requireId(req.params.id, 'id');
  const includeUnavailable = optionalBoolean(req.query.includeUnavailable, 'includeUnavailable');

  const [restaurant, menu] = await Promise.all([
    query(Q.GET_RESTAURANT, [restaurantId]),
    query(Q.GET_MENU_BY_CATEGORY, [restaurantId, includeUnavailable]),
  ]);
  if (restaurant.rowCount === 0) throw new HttpError(404, `Restaurant ${restaurantId} not found.`);

  res.json({ restaurant: restaurant.rows[0], categories: menu.rows });
});

// POST /api/restaurants/:id/menu-items
router.post('/:id/menu-items', createMenuItem);

router.get('/:id/orders', listRestaurantOrders);

router.get('/:id/reviews', listRestaurantReviews);
router.get('/:id/review-insights', restaurantReviewInsights);

export default router;
